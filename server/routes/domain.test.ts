import { describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import type { EntryResult, Transaction } from '../../shared/types.ts'
import { installmentPlans, parserMemory, transactions } from '../db/schema.ts'
import { seedBasics } from '../test-seed.ts'
import { testApp } from '../test-utils.ts'

async function setup() {
  const t = await testApp()
  const cookie = await t.login()
  const s = await seedBasics(t, cookie)
  const entry = (text: string, clientId: string, overrides?: object) => t.req('POST', '/api/entries', { cookie, body: { text, clientId, overrides } })
  return { t, cookie, s, entry }
}

describe('cadastros', () => {
  it('categoria em uso → DELETE arquiva e transações mantêm categoryId; sem uso → apaga', async () => {
    const { t, cookie, s, entry } = await setup()
    await entry('32 almoço restaurante', 'c1', { categoryId: s.comerFora.id })
    const res = await t.req('DELETE', `/api/categories/${s.comerFora.id}`, { cookie })
    expect(await res.json()).toEqual({ archived: true })
    const cats = (await (await t.req('GET', '/api/categories', { cookie })).json()) as { id: string; archivedAt: string | null }[]
    expect(cats.find((c) => c.id === s.comerFora.id)!.archivedAt).not.toBeNull()
    const [tx] = await t.db.select().from(transactions)
    expect(tx!.categoryId).toBe(s.comerFora.id)
    expect(await (await t.req('DELETE', `/api/categories/${s.mercado.id}`, { cookie })).json()).toEqual({ archived: false })
    const after = (await (await t.req('GET', '/api/categories', { cookie })).json()) as { id: string }[]
    expect(after.some((c) => c.id === s.mercado.id)).toBe(false)
  })
})

describe('POST /entries', () => {
  it("'32 almoço' → 201, pix paid, memória 'almoco' incrementada", async () => {
    const { t, s, entry } = await setup()
    await t.db.insert(parserMemory).values({ token: 'almoco', categoryId: s.comerFora.id, hits: 5 })
    const res = await entry('32 almoço', 'c1')
    expect(res.status).toBe(201)
    const body = (await res.json()) as EntryResult
    expect(body.transactions).toHaveLength(1)
    expect(body.transactions[0]).toMatchObject({ amountCents: 3200, title: 'Almoço', paymentMethodId: s.pix.id, status: 'paid', categoryId: s.comerFora.id, date: '2026-11-19' })
    const [mem] = await t.db.select().from(parserMemory).where(eq(parserMemory.token, 'almoco'))
    expect(mem!.hits).toBe(6)
  })

  it('mesmo clientId → 200 e uma linha só (Review Focus 2)', async () => {
    const { t, entry } = await setup()
    const first = (await (await entry('32 almoço', 'dup')).json()) as EntryResult
    const second = await entry('32 almoço', 'dup')
    expect(second.status).toBe(200)
    expect(((await second.json()) as EntryResult).transactions[0]!.id).toBe(first.transactions[0]!.id)
    expect(await t.db.select().from(transactions)).toHaveLength(1)
  })

  it("'almoço' → 422 missing_amount", async () => {
    const { entry } = await setup()
    const res = await entry('almoço', 'c1')
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'missing_amount' })
  })

  it("'1200 tv 10x nubank' → 10 pending, soma 120000, 1ª fatura 2026-12, um plano", async () => {
    const { t, s, entry } = await setup()
    const res = await entry('1200 tv 10x nubank', 'c1')
    expect(res.status).toBe(201)
    const txs = ((await res.json()) as EntryResult).transactions
    expect(txs).toHaveLength(10)
    expect(txs.every((x) => x.status === 'pending' && x.paymentMethodId === s.nubank.id)).toBe(true)
    expect(txs.reduce((sum, x) => sum + x.amountCents, 0)).toBe(120000)
    expect(txs[0]!.statementMonth).toBe('2026-12')
    expect(txs[0]).toMatchObject({ installmentNumber: 1, installmentCount: 10 })
    expect(await t.db.select().from(installmentPlans)).toHaveLength(1)
  })

  it('override installments null força sem parcelas; override com parcelas cria o plano', async () => {
    const { entry } = await setup()
    const none = ((await (await entry('1200 tv 10x nubank', 'a', { installments: null })).json()) as EntryResult).transactions
    expect(none).toHaveLength(1)
    const forced = ((await (await entry('300 cadeira', 'b', { installments: { count: 3, mode: 'total' } })).json()) as EntryResult).transactions
    expect(forced.map((x) => x.amountCents)).toEqual([10000, 10000, 10000])
  })

  it('despesa com data futura nasce pending; crédito nasce pending', async () => {
    const { entry } = await setup()
    const future = ((await (await entry('aluguel 1500 5/12', 'a')).json()) as EntryResult).transactions[0]!
    expect(future).toMatchObject({ date: '2026-12-05', status: 'pending' })
    const credit = ((await (await entry('50 lanche nubank', 'b')).json()) as EntryResult).transactions[0]!
    expect(credit).toMatchObject({ status: 'pending', statementMonth: '2026-12' })
  })

  it('override categoryId vence o leitor e ensina a memória', async () => {
    const { t, s, entry } = await setup()
    const tx = ((await (await entry('40 uber', 'a', { categoryId: s.mercado.id })).json()) as EntryResult).transactions[0]!
    expect(tx.categoryId).toBe(s.mercado.id)
    const [mem] = await t.db.select().from(parserMemory).where(eq(parserMemory.token, 'uber'))
    expect(mem).toMatchObject({ categoryId: s.mercado.id, hits: 1 })
  })

  it('feedback.remainingBudgetCents = meta − gasto da categoria no mês', async () => {
    const { entry, s } = await setup()
    await entry('100 restaurante', 'a')
    const body = (await (await entry('32 lanche', 'b')).json()) as EntryResult
    expect(body.feedback).toMatchObject({ categoryId: s.comerFora.id, remainingBudgetCents: 50000 - 13200 })
  })

  it('/v1/entries com cookie e sem bearer → 401; com bearer → 201', async () => {
    const { t, cookie } = await setup()
    expect((await t.req('POST', '/api/v1/entries', { cookie, body: { text: '32 almoço', clientId: 'bot-1' } })).status).toBe(401)
    const { token } = (await (await t.req('POST', '/api/tokens', { cookie, body: { name: 'bot' } })).json()) as { token: string }
    const res = await t.req('POST', '/api/v1/entries', { body: { text: '32 almoço', clientId: 'bot-1' }, headers: { authorization: `Bearer ${token}` } })
    expect(res.status).toBe(201)
  })
})

describe('PATCH /transactions', () => {
  it('mudar data ou cartão recalcula statementMonth', async () => {
    const { t, cookie, s, entry } = await setup()
    const tx = ((await (await entry('50 lanche nubank', 'a')).json()) as EntryResult).transactions[0]!
    expect(tx.statementMonth).toBe('2026-12')
    const moved = (await (await t.req('PATCH', `/api/transactions/${tx.id}`, { cookie, body: { date: '2026-11-29' } })).json()) as Transaction
    expect(moved.statementMonth).toBe('2027-01')
    const toPix = (await (await t.req('PATCH', `/api/transactions/${tx.id}`, { cookie, body: { paymentMethodId: s.pix.id } })).json()) as Transaction
    expect(toPix.statementMonth).toBeNull()
  })
})


describe('editar o cartão recalcula a fatura (Peneira)', () => {
  it('fechamento 28 → 10: compra de 20/11 vai de 2026-12 para 2027-01', async () => {
    const { t, cookie, s, entry } = await setup()
    const tx = ((await (await entry('50 lanche nubank', 'a', { date: '2026-11-20' })).json()) as EntryResult).transactions[0]!
    expect(tx.statementMonth).toBe('2026-12')
    expect((await t.req('PATCH', `/api/payment-methods/${s.nubank.id}`, { cookie, body: { closingDay: 10 } })).status).toBe(200)
    const [row] = await t.db.select().from(transactions).where(eq(transactions.id, tx.id))
    expect(row!.statementMonth).toBe('2027-01')
  })

  it('crédito → pix: zera a fatura e marca como pagas as compras já passadas', async () => {
    const { t, cookie, s, entry } = await setup()
    const past = ((await (await entry('50 lanche nubank', 'a')).json()) as EntryResult).transactions[0]!
    const future = ((await (await entry('80 show nubank 5/12', 'b')).json()) as EntryResult).transactions[0]!
    const res = await t.req('PATCH', `/api/payment-methods/${s.nubank.id}`, { cookie, body: { kind: 'pix', closingDay: null, dueDay: null } })
    expect(res.status).toBe(200)
    const [p] = await t.db.select().from(transactions).where(eq(transactions.id, past.id))
    const [f] = await t.db.select().from(transactions).where(eq(transactions.id, future.id))
    expect(p).toMatchObject({ statementMonth: null, status: 'paid' })
    expect(f).toMatchObject({ statementMonth: null, status: 'pending' })
  })
})
