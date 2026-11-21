import { addMonthsToKey, monthKeyOf } from '@shared/dates.ts'
import { formatBRL, parseAmount } from '@shared/money.ts'
import { normalize, words } from '@shared/parser/normalize.ts'
import { parseEntry } from '@shared/parser/index.ts'
import { assistantBodySchema } from '@shared/schemas.ts'
import type {
  AssistantAction,
  AssistantApplyResult,
  AssistantProposal,
  AssistantResponse,
  ISODate,
  MonthKey,
  MonthView,
  ParserContext,
  PaymentMethod,
} from '@shared/types.ts'
import { ApiError } from './client.ts'

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MONTH_LABEL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const monthLabel = (m: MonthKey) => MONTH_LABEL[Number(m.slice(5, 7)) - 1] ?? m
const brl = (c: number) => formatBRL(c)

interface Deps {
  today: () => ISODate
  nowMs: () => number
  newId: (prefix: string) => string
  parserContext: () => Omit<ParserContext, 'today'>
  monthView: (month: MonthKey) => MonthView
  /** Total atual da fatura (0 se não houver lançamentos nela). */
  statementTotal: (card: PaymentMethod, month: MonthKey) => number
  /** Mês da fatura em que uma compra de hoje cairia. */
  currentStatementMonth: (card: PaymentMethod) => MonthKey | null
  /** Executa uma ação (já validada) e devolve quando terminou. */
  runAction: (action: AssistantAction) => Promise<void>
}

export const BUSY_REPLY = 'O assistente está ocupado agora. Tente de novo em instantes.'

const PROPOSAL_TTL_MS = 10 * 60 * 1000

/**
 * Assistente no adaptador mock: respostas plausíveis sem modelo. Pergunta
 * ("quanto…", "…?") responde com os números do mês; "ajusta a fatura … para N"
 * propõe um ajuste; um lançamento que o leitor não entendeu bem vira proposta
 * de lançamento. Nada é escrito antes do apply, que é de uso único e vence em 10 min.
 */
export function createAssistantMock(d: Deps) {
  const proposals = new Map<string, { proposal: AssistantProposal; expiresAt: number; applied: boolean }>()

  function propose(reply: string, summary: string[], actions: AssistantAction[]): AssistantResponse {
    const proposal: AssistantProposal = { id: d.newId('prop'), summary, actions }
    proposals.set(proposal.id, { proposal, expiresAt: d.nowMs() + PROPOSAL_TTL_MS, applied: false })
    return { reply, proposal }
  }

  function findCard(norm: string): PaymentMethod | undefined {
    const ctx = d.parserContext()
    const cards = ctx.paymentMethods.filter((p) => p.kind === 'credit' && !p.archivedAt)
    const tokens = new Set(words(norm))
    return (
      cards.find((c) => tokens.has(normalize(c.name)) || c.aliases.some((a) => tokens.has(normalize(a)))) ??
      cards.find((c) => c.id === ctx.defaults.creditCardId) ??
      cards[0]
    )
  }

  function mentionedMonth(norm: string, fallback: MonthKey): MonthKey {
    const idx = MONTHS.findIndex((m) => words(norm).includes(m))
    if (idx < 0) return fallback
    const year = Number(fallback.slice(0, 4))
    const candidate = `${year}-${String(idx + 1).padStart(2, '0')}`
    // "dezembro" dito em novembro é este ano; "janeiro" dito em novembro é o ano que vem.
    return candidate < addMonthsToKey(fallback, -6) ? `${year + 1}-${candidate.slice(5)}` : candidate
  }

  function answerQuestion(norm: string): AssistantResponse {
    const month = monthKeyOf(d.today())
    const view = d.monthView(month)
    const ctx = d.parserContext()
    const category = ctx.categories.find((c) => !c.archivedAt && words(norm).some((w) => normalize(c.name).split(/\s+/).includes(w) || c.keywords.includes(w)))
    if (category) {
      const line = view.totals.byCategory.find((c) => c.categoryId === category.id)
      const spent = line?.spentCents ?? 0
      const budget = category.monthlyBudgetCents
      return {
        reply: `Em ${monthLabel(month)} você gastou ${brl(spent)} com ${category.name}${budget ? `, de uma meta de ${brl(budget)}` : ''}.`,
        proposal: null,
      }
    }
    return {
      reply: `Em ${monthLabel(month)} entrou ${brl(view.totals.incomeCents)} e saiu ${brl(view.totals.expenseCents)}. Sobram ${brl(view.totals.freeCents)} livres.`,
      proposal: null,
    }
  }

  function respond(raw: unknown): AssistantResponse {
    const body = assistantBodySchema.safeParse(raw)
    if (!body.success) throw new ApiError(400, 'invalid_body', body.error.issues)
    const text = body.data.message
    const norm = normalize(text)

    // Simula o Gemini sobrecarregado (503 assistant_busy), para ver a bolha no dev.
    if (norm.includes('assistente ocupado')) throw new ApiError(503, 'assistant_busy', { reply: BUSY_REPLY })

    if (/^(ajusta|ajuste|muda|mude)\b/.test(norm) && words(norm).includes('fatura')) {
      const card = findCard(norm)
      const numbers = text.match(/\d[\d.,]*/g) ?? []
      const target = numbers.length ? parseAmount(numbers[numbers.length - 1]!) : null
      if (!card) return { reply: 'Não achei nenhum cartão de crédito cadastrado.', proposal: null }
      if (target === null) return { reply: `Para quanto devo ajustar a fatura do ${card.name}?`, proposal: null }
      const month = mentionedMonth(norm, d.currentStatementMonth(card) ?? monthKeyOf(d.today()))
      const current = d.statementTotal(card, month)
      const diff = target - current
      if (diff === 0) return { reply: `A fatura do ${card.name} de ${monthLabel(month)} já está em ${brl(target)}.`, proposal: null }
      return propose(
        `A fatura do ${card.name} de ${monthLabel(month)} está em ${brl(current)}. Posso ajustar para ${brl(target)}:`,
        [
          `Ajustar a fatura do ${card.name} de ${monthLabel(month)} de ${brl(current)} para ${brl(target)}`,
          diff > 0 ? `Lança "Ajuste da fatura de ${monthLabel(month)}": ${brl(diff)} a mais` : `Lança um crédito de ajuste de ${brl(-diff)} na fatura`,
        ],
        [{ type: 'adjust_statement', args: { paymentMethodId: card.id, month, targetCents: target } }],
      )
    }

    if (text.trim().endsWith('?') || /^(quanto|quanta|qual|quais|o que|quando)\b/.test(norm)) return answerQuestion(norm)

    const parsed = parseEntry(text, { today: d.today(), ...d.parserContext() })
    if (parsed.amountCents !== null) {
      const ctx = d.parserContext()
      const title = parsed.title || 'Lançamento'
      const category = ctx.categories.find((c) => c.id === parsed.categoryId)
      return propose(
        'Entendi assim, confere?',
        [`Lançar "${title}": ${brl(parsed.amountCents)} em ${parsed.date.slice(8, 10)}/${parsed.date.slice(5, 7)}${category ? ` (${category.name})` : ' (sem categoria)'}`],
        [
          {
            type: 'create_transaction',
            args: {
              title,
              amountCents: parsed.amountCents,
              kind: parsed.kind,
              date: parsed.date,
              categoryId: parsed.categoryId,
              paymentMethodId: parsed.paymentMethodId,
            },
          } as AssistantAction,
        ],
      )
    }

    return { reply: 'Não entendi o valor. Escreva algo como "32 almoço" ou pergunte "quanto gastei este mês?".', proposal: null }
  }

  async function apply(id: string): Promise<AssistantApplyResult> {
    const entry = proposals.get(id)
    if (!entry) throw new ApiError(404, 'not_found')
    if (entry.applied) throw new ApiError(409, 'already_applied')
    if (d.nowMs() > entry.expiresAt) throw new ApiError(410, 'expired')
    entry.applied = true
    for (const action of entry.proposal.actions) await d.runAction(action)
    return { summary: entry.proposal.summary }
  }

  return { respond, apply }
}
