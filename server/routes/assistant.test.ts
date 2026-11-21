import { describe, expect, it } from 'vitest'
import type { AssistantApplyResult, AssistantResponse, MonthView } from '../../shared/types.ts'
import { ModelHttpError, type AssistantModel, type ModelMessage, type ModelTurn } from '../assistant/model.ts'
import { transactions } from '../db/schema.ts'
import { seedBasics } from '../test-seed.ts'
import { TEST_NOW, testApp } from '../test-utils.ts'

/** Modelo falso: devolve os passos do roteiro em ordem e guarda as mensagens que recebeu. */
function scripted(turns: ModelTurn[]) {
  const seen: ModelMessage[][] = []
  const model: AssistantModel = async ({ messages }) => {
    seen.push(structuredClone(messages))
    const next = turns.shift()
    if (!next) throw new Error('roteiro acabou')
    return next
  }
  return { model, seen }
}
const call = (name: string, args: Record<string, unknown>): ModelTurn => ({ text: null, calls: [{ id: `c-${name}`, name, args }] })
const say = (text: string): ModelTurn => ({ text, calls: [] })

async function setup(turns: ModelTurn[]) {
  const base = await testApp()
  const cookie = await base.login()
  const s = await seedBasics(base, cookie)
  const { model, seen } = scripted(turns)
  let now = TEST_NOW
  const t = await testApp({ db: base.db, assistantModel: model, now: () => now })
  const ask = async (message: string) => (await (await t.req('POST', '/api/assistant', { cookie, body: { message } })).json()) as AssistantResponse
  const apply = (id: string) => t.req('POST', `/api/assistant/proposals/${id}/apply`, { cookie })
  const setNow = (d: Date) => (now = d)
  return { t, cookie, s, seen, ask, apply, setNow }
}

const proposalOf = (r: AssistantResponse) => {
  if ('unavailable' in r || !r.proposal) throw new Error('sem proposta')
  return r.proposal
}

describe('assistente', () => {
  it('pergunta usa leitura e não gera proposta', async () => {
    const { ask, seen } = await setup([call('get_month', { month: '2026-11' }), say('Você gastou R$ 32 em novembro.')])
    const r = await ask('quanto gastei em novembro?')
    expect(r).toEqual({ reply: 'Você gastou R$ 32 em novembro.', proposal: null })
    const toolMsg = seen[1]!.at(-1)!
    expect(toolMsg.role).toBe('tool')
    expect(toolMsg.role === 'tool' && toolMsg.results[0]).toMatchObject({ id: 'c-get_month', name: 'get_month', response: { month: '2026-11', totals: { expenseCents: 0 } } })
  })

  it('pedido de escrita gera proposta sem tocar no banco; apply aplica e é de uso único', async () => {
    const { t, s, ask, apply } = await setup([])
    t.deps.assistantModel = scripted([
      call('create_transaction', { title: 'Farmácia', amountCents: 4590, kind: 'expense', date: '2026-11-18', paymentMethodId: s.pix.id }),
      say('Vou lançar a farmácia.'),
    ]).model
    const p = proposalOf(await ask('lança 45,90 de farmácia ontem no pix'))
    expect(p.summary).toEqual(['Lançar despesa "Farmácia" de R$ 45,90 em 18/11/2026 no Pix'])
    expect(await t.db.select().from(transactions)).toHaveLength(0)

    const res = await apply(p.id)
    expect(res.status).toBe(200)
    expect(((await res.json()) as AssistantApplyResult).summary).toEqual(p.summary)
    const rows = await t.db.select().from(transactions)
    expect(rows).toMatchObject([{ title: 'Farmácia', amountCents: 4590, status: 'paid' }])
    expect((await apply(p.id)).status).toBe(409)
  })

  it('apply é tudo ou nada; proposta vencida → 410', async () => {
    const { t, cookie, s, ask, apply, setNow } = await setup([])
    const entry = await t.req('POST', '/api/entries', { cookie, body: { text: '10 café', clientId: 'x1' } })
    const txId = ((await entry.json()) as { transactions: { id: string }[] }).transactions[0]!.id
    // Roteiro montado depois de saber o id.
    const turns = [call('create_transaction', { title: 'Pão', amountCents: 900, kind: 'expense', date: '2026-11-19', paymentMethodId: s.pix.id }), call('delete_transaction', { id: txId }), say('ok')]
    const { model } = scripted(turns)
    t.deps.assistantModel = model
    const p = proposalOf(await ask('lança pão e apaga o café'))
    expect(p.actions.map((a) => a.type)).toEqual(['create_transaction', 'delete_transaction'])

    await t.req('DELETE', `/api/transactions/${txId}`, { cookie }) // some antes do apply
    expect((await apply(p.id)).status).toBe(404)
    expect((await t.db.select().from(transactions)).map((r) => r.title)).toEqual([]) // o Pão não ficou

    t.deps.assistantModel = scripted([call('create_transaction', { title: 'Pão', amountCents: 900, kind: 'expense', date: '2026-11-19' }), say('ok')]).model
    const p2 = proposalOf(await ask('lança pão'))
    setNow(new Date(TEST_NOW.getTime() + 11 * 60_000))
    expect((await apply(p2.id)).status).toBe(410)
  })

  it('ação com id inválido é descartada e o modelo recebe o erro', async () => {
    const { ask, seen } = await setup([call('delete_transaction', { id: '00000000-0000-4000-8000-000000000000' }), say('Não achei esse lançamento.')])
    const r = await ask('apaga o lançamento x')
    expect(r).toEqual({ reply: 'Não achei esse lançamento.', proposal: null })
    const toolMsg = seen[1]!.at(-1)!
    expect(toolMsg.role === 'tool' && (toolMsg.results[0]!.response as { error: string }).error).toMatch(/descartada/)
  })

  it('adjust_statement: diferença positiva vira despesa, negativa vira crédito que reduz a fatura', async () => {
    const { t, cookie, s, ask, apply } = await setup([])
    await t.req('POST', '/api/entries', { cookie, body: { text: '100 tv nubank', clientId: 'tv' } }) // fatura de dezembro
    const statement = async () => ((await (await t.req('GET', '/api/months/2026-12', { cookie })).json()) as MonthView).statements.find((x) => x.paymentMethodId === s.nubank.id)!

    t.deps.assistantModel = scripted([call('adjust_statement', { paymentMethodId: s.nubank.id, month: '2026-12', targetCents: 14300 }), say('ok')]).model
    const up = proposalOf(await ask('ajusta a fatura de dezembro do nubank para 143'))
    expect(up.summary).toEqual(['Ajustar a fatura de dezembro do Nubank para R$ 143,00'])
    expect((await apply(up.id)).status).toBe(200)
    expect((await statement()).totalCents).toBe(14300)

    t.deps.assistantModel = scripted([call('adjust_statement', { paymentMethodId: s.nubank.id, month: '2026-12', targetCents: 9000 }), say('ok')]).model
    expect((await apply(proposalOf(await ask('ajusta para 90')).id)).status).toBe(200)
    expect((await statement()).totalCents).toBe(9000)

    const adj = (await t.db.select().from(transactions)).filter((r) => r.adjustment).map((r) => ({ kind: r.kind, amountCents: r.amountCents, statementMonth: r.statementMonth }))
    expect(adj).toEqual([
      { kind: 'expense', amountCents: 4300, statementMonth: '2026-12' },
      { kind: 'income', amountCents: 5300, statementMonth: '2026-12' },
    ])
  })

  it('503 do modelo: repete até 2 vezes; na 3ª falha responde 503 assistant_busy', async () => {
    const busy = () => Promise.reject(new ModelHttpError(503))
    const flaky = (fails: number): AssistantModel => {
      let n = 0
      return async () => (n++ < fails ? busy() : say('Tudo certo.'))
    }
    const { t, cookie } = await setup([])
    t.deps.assistantModel = flaky(2)
    const ok = await t.req('POST', '/api/assistant', { cookie, body: { message: 'oi' } })
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ reply: 'Tudo certo.', proposal: null })

    t.deps.assistantModel = flaky(3)
    const res = await t.req('POST', '/api/assistant', { cookie, body: { message: 'oi' } })
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'assistant_busy', reply: 'O assistente está ocupado agora. Tente de novo em instantes.' })
  }, 15_000)

  it('sem chave (sem modelo) → unavailable', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const res = await t.req('POST', '/api/assistant', { cookie, body: { message: 'oi' } })
    expect(await res.json()).toEqual({ unavailable: true })
  })
})
