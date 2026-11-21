import { and, eq, gt, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { APP_TZ, monthKeyOf, todayIn } from '../../shared/dates.ts'
import { assistantActionSchema, type AssistantAction, type AssistantApplyResult, type AssistantBody, type AssistantResponse } from '../../shared/schemas.ts'
import { assistantProposals } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { loadParserContext } from '../services/context.ts'
import { DomainError } from '../services/errors.ts'
import { isUuid } from '../services/mappers.ts'
import { getMonthView } from '../services/month-view.ts'
import { applyAction, checkAction, summarizeAction } from './actions.ts'
import { callWithRetry, ModelBusyError, type AssistantModel, type ModelMessage } from './model.ts'
import { isReadTool, readTools, toolDeclarations } from './tools.ts'

export const ASSISTANT_MAX_STEPS = 6
/** Orçamento do loop inteiro (a função da Vercel tem maxDuration 60 s). */
export const ASSISTANT_TIMEOUT_MS = 40_000
export const PROPOSAL_TTL_MS = 10 * 60_000

/** Contexto do sistema: só dados de finanças (nada de auth, tokens, sessões, passkeys ou push). */
async function systemPrompt(db: Db, now: Date): Promise<string> {
  const today = todayIn(APP_TZ, now)
  const ctx = await loadParserContext(db)
  const { totals } = await getMonthView(db, monthKeyOf(today), today, now)
  const context = {
    today,
    timezone: APP_TZ,
    categories: ctx.categories.map((c) => ({ id: c.id, name: c.name, monthlyBudgetCents: c.monthlyBudgetCents })),
    paymentMethods: ctx.paymentMethods.map((p) => ({ id: p.id, name: p.name, kind: p.kind, aliases: p.aliases, closingDay: p.closingDay, dueDay: p.dueDay })),
    defaults: ctx.defaults,
    currentMonth: { month: monthKeyOf(today), incomeCents: totals.incomeCents, expenseCents: totals.expenseCents, freeCents: totals.freeCents },
  }
  return [
    'Você é o assistente do organizaME, app de finanças pessoais de um único usuário no Brasil. Responda em português do Brasil, curto e direto, em texto simples: sem markdown (nada de asteriscos, # ou tabelas); listas com hífen são ok.',
    'Valores são sempre centavos inteiros (R$ 32,50 = 3250). Datas YYYY-MM-DD; meses YYYY-MM. A fatura leva o nome do mês de vencimento.',
    'Use as ferramentas de leitura para responder perguntas. Para mudar qualquer coisa, chame as ferramentas de escrita: elas só montam uma proposta que o dono confirma depois. Nunca diga que já alterou algo; diga o que vai ser feito após a confirmação.',
    'Use só ids que aparecem no contexto ou nos resultados das ferramentas.',
    `Contexto: ${JSON.stringify(context)}`,
  ].join('\n')
}

/**
 * Conversa com o modelo (máx. 6 passos, 20 s). Leituras rodam na hora; escritas viram ações validadas
 * e acumuladas numa proposta gravada por 10 min. Nada é escrito no domínio aqui.
 */
export async function runAssistant(db: Db, model: AssistantModel, body: AssistantBody, now: Date): Promise<AssistantResponse> {
  const signal = AbortSignal.timeout(ASSISTANT_TIMEOUT_MS)
  // Relógio real (não o `now` injetado): é o prazo da função, não a data do domínio.
  const deadline = Date.now() + ASSISTANT_TIMEOUT_MS
  const messages: ModelMessage[] = [
    ...(body.history ?? []).map((h): ModelMessage => (h.role === 'user' ? { role: 'user', text: h.text } : { role: 'model', text: h.text, calls: [] })),
    { role: 'user', text: body.message },
  ]
  const actions: AssistantAction[] = []
  let reply: string | null = null

  try {
    const system = await systemPrompt(db, now)
    for (let step = 0; step < ASSISTANT_MAX_STEPS; step++) {
      const turn = await callWithRetry(model, { system, messages, tools: toolDeclarations, signal }, deadline)
      messages.push({ role: 'model', text: turn.text, calls: turn.calls, raw: turn.raw })
      if (turn.calls.length === 0) {
        reply = turn.text
        break
      }
      const results: { id?: string; name: string; response: unknown }[] = []
      for (const call of turn.calls) {
        results.push({ id: call.id, name: call.name, response: await runCall(db, call.name, call.args, actions, now) })
      }
      messages.push({ role: 'tool', results })
    }
  } catch (err) {
    if (err instanceof ModelBusyError) throw err
    console.error('[assistant] modelo falhou', err instanceof Error ? err.message : err)
    return { unavailable: true }
  }

  reply ??= actions.length > 0 ? 'Preparei as mudanças abaixo. Confira antes de confirmar.' : 'Não consegui concluir. Tente dizer de outro jeito.'
  if (actions.length === 0) return { reply, proposal: null }

  const summary = await Promise.all(actions.map((a) => summarizeAction(db, a)))
  const [row] = await db
    .insert(assistantProposals)
    .values({ actions, summary, expiresAt: new Date(now.getTime() + PROPOSAL_TTL_MS) })
    .returning({ id: assistantProposals.id })
  return { reply, proposal: { id: row!.id, summary, actions } }
}

async function runCall(db: Db, name: string, args: Record<string, unknown>, actions: AssistantAction[], now: Date): Promise<unknown> {
  try {
    if (isReadTool(name)) {
      const tool = readTools[name]
      const parsed = tool.schema.safeParse(args)
      if (!parsed.success) return { error: 'argumentos inválidos', details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }
      return await (tool.run as (db: Db, a: unknown, now: Date) => Promise<unknown>)(db, parsed.data, now)
    }
    const parsed = assistantActionSchema.safeParse({ type: name, args })
    if (!parsed.success) return { error: `ferramenta desconhecida ou argumentos inválidos: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` }
    const problem = await checkAction(db, parsed.data)
    if (problem) return { error: `ação descartada: ${problem}` }
    actions.push(parsed.data)
    return { queued: true, note: 'Entrou na proposta; só será aplicada depois que o dono confirmar.' }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'erro' }
  }
}

/** Aplica a proposta inteira numa transação (tudo ou nada), uma única vez. 404 / 409 aplicada / 410 vencida. */
export async function applyProposal(db: Db, id: string, now: Date): Promise<AssistantApplyResult> {
  if (!isUuid(id)) throw new DomainError(404, 'not_found')
  return db.transaction(async (txRaw) => {
    const tx = txRaw as unknown as Db
    const [p] = await tx
      .update(assistantProposals)
      .set({ appliedAt: now })
      .where(and(eq(assistantProposals.id, id), isNull(assistantProposals.appliedAt), gt(assistantProposals.expiresAt, now)))
      .returning()
    if (!p) {
      const [existing] = await tx.select().from(assistantProposals).where(eq(assistantProposals.id, id))
      if (!existing) throw new DomainError(404, 'not_found')
      throw existing.appliedAt ? new DomainError(409, 'already_applied') : new DomainError(410, 'expired')
    }
    const actions = z.array(assistantActionSchema).parse(p.actions)
    for (const a of actions) await applyAction(tx, a, now)
    return { summary: z.array(z.string()).parse(p.summary) }
  })
}
