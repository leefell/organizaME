import { MAX_CENTS } from '../money.ts'
import type { Kind, ParsedEntry, ParserContext, ParserMemory, PaymentMethod } from '../types.ts'
import { detectAmount } from './amount.ts'
import { scoreCategories } from './category.ts'
import { detectDate } from './date.ts'
import { detectInstallments } from './installments.ts'
import { STOPWORDS, toTokens, tokenize, words, type Tok } from './normalize.ts'
import { detectPayment } from './payment.ts'

export { normalize, tokenize } from './normalize.ts'

/** Palavras que indicam receita e saem do título. */
const INCOME_MARKERS = new Set(['recebi', 'recebido', 'entrou', 'ganhei'])
/** Palavras que indicam receita e ficam no título. */
const INCOME_WORDS = new Set(['salario'])
/** Palavras que forçam despesa (vencem "salário") e saem do título. */
const EXPENSE_MARKERS = new Set(['paguei', 'gastei', 'comprei'])

/**
 * Lê um lançamento escrito como se fala ("32 almoço", "1200 tv 10x nubank").
 * Puro e determinístico: usado na prévia do navegador e na rota do bot.
 * `title` pode vir vazio quando o texto é só o valor; quem salva decide o título padrão.
 */
export function parseEntry(text: string, ctx: ParserContext): ParsedEntry {
  const toks = toTokens(text)
  const kind = detectKind(toks)
  const detected = detectInstallments(toks)
  const date = detectDate(toks, ctx.today) ?? ctx.today
  const mentioned = detectPayment(toks, ctx.paymentMethods)
  const amountCents = detectAmount(toks, numericKeywords(ctx))
  const installments = detected && amountCents !== null && installmentsFit(amountCents, detected) ? detected : null
  const title = buildTitle(toks)
  const category = scoreCategories(title, ctx.categories, ctx.memory)

  return {
    amountCents,
    kind,
    date,
    title,
    ...category,
    paymentMethodId: installments ? creditCardFor(mentioned, ctx) : (mentioned?.id ?? ctx.defaults.paymentMethodId),
    installments,
  }
}

/** Registra as palavras do título → categoria. Não muta a memória recebida. */
export function learn(memory: ParserMemory, title: string, categoryId: string): ParserMemory {
  const next: ParserMemory = { ...memory }
  for (const tok of new Set(tokenize(title))) {
    next[tok] = { ...next[tok], [categoryId]: (next[tok]?.[categoryId] ?? 0) + 1 }
  }
  return next
}

function detectKind(toks: Tok[]): Kind {
  let kind: Kind = 'expense'
  let forcedExpense = false
  for (const t of toks) {
    if (t.used) continue
    if (EXPENSE_MARKERS.has(t.norm) || t.norm === '-') {
      t.used = true
      forcedExpense = true
    } else if (/^-\d/.test(t.norm)) {
      t.norm = t.norm.slice(1)
      t.raw = t.raw.slice(1)
      forcedExpense = true
    } else if (t.norm === '+' || INCOME_MARKERS.has(t.norm)) {
      t.used = true
      kind = 'income'
    } else if (t.norm.startsWith('+')) {
      t.norm = t.norm.slice(1)
      t.raw = t.raw.slice(1)
      kind = 'income'
    } else if (INCOME_WORDS.has(t.norm)) {
      kind = 'income'
    }
  }
  return forcedExpense ? 'expense' : kind
}

/** Total das parcelas cabe no banco e cada parcela tem pelo menos 1 centavo. */
function installmentsFit(amountCents: number, i: { count: number; mode: 'total' | 'each' }): boolean {
  const total = i.mode === 'each' ? amountCents * i.count : amountCents
  return total <= MAX_CENTS && total >= i.count
}

/** Palavras-chave e apelidos que são números ("99"): não viram valor se houver outro número. */
function numericKeywords(ctx: ParserContext): Set<string> {
  const labels = [
    ...ctx.categories.filter((c) => c.archivedAt === null).flatMap((c) => [c.name, ...c.keywords]),
    ...ctx.paymentMethods.filter((m) => m.archivedAt === null).flatMap((m) => [m.name, ...m.aliases]),
  ]
  return new Set(labels.flatMap((l) => words(l)).filter((w) => /^\d+$/.test(w)))
}

/** Parcelamento é sempre no crédito: o cartão citado, senão o padrão, senão o único cartão ativo. */
function creditCardFor(mentioned: PaymentMethod | null, ctx: ParserContext): string | null {
  if (mentioned?.kind === 'credit') return mentioned.id
  if (ctx.defaults.creditCardId) return ctx.defaults.creditCardId
  const cards = ctx.paymentMethods.filter((m) => m.kind === 'credit' && m.archivedAt === null)
  return cards.length === 1 ? cards[0]!.id : null
}

function buildTitle(toks: Tok[]): string {
  const rest = toks.filter((t) => !t.used).map((t) => t.raw)
  while (rest.length && STOPWORDS.has(normalizeWord(rest[0]!))) rest.shift()
  while (rest.length && STOPWORDS.has(normalizeWord(rest[rest.length - 1]!))) rest.pop()
  const title = rest.join(' ')
  return title ? title[0]!.toUpperCase() + title.slice(1) : ''
}

const normalizeWord = (w: string) => toTokens(w)[0]?.norm ?? ''

/** Verbos de comando e palavras de pergunta que levam a frase direto ao assistente (sem acento, minúsculas). */
const ASSISTANT_STARTS = ['ajusta', 'ajuste', 'muda', 'mude', 'apaga', 'apague', 'exclui', 'exclua', 'paga', 'pague', 'marca', 'marque', 'cria', 'crie', 'quanto', 'quanta', 'qual', 'quais', 'o que', 'quando']

/**
 * A frase vai para o assistente quando o leitor simples não entendeu (sem valor ou ≥ 4 palavras
 * sobrando no título) ou quando é um comando/pergunta. Sem palpite de categoria NÃO basta: salva
 * direto sem categoria (lançar num passo só).
 */
export function needsAssistant(text: string, parsed: ParsedEntry): boolean {
  const t = toTokens(text).map((x) => x.norm).join(' ')
  if (!t) return false
  if (text.trim().endsWith('?')) return true
  if (ASSISTANT_STARTS.some((w) => t === w || t.startsWith(`${w} `))) return true
  if (parsed.amountCents === null) return true
  return words(parsed.title).filter((w) => !STOPWORDS.has(w)).length >= 4
}
