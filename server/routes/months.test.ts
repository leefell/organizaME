import { describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import type { EntryResult, MonthView, Recurrence, Statement } from '../../shared/types.ts'
import { transactions } from '../db/schema.ts'
import { seedBasics } from '../test-seed.ts'
import { testApp } from '../test-utils.ts'

async function setup(now?: () => Date) {
  const base = await testApp()
  const cookie = await base.login()
  const s = await seedBasics(base, cookie)
  const t = now ? await testApp({ db: base.db, now }) : base
  const month = async (m: string) => (await (await t.req('GET', `/api/months/${m}`, { cookie })).json()) as MonthView
  const addRec = async (body: object) => (await (await t.req('POST', '/api/recurrences', { cookie, body })).json()) as Recurrence
  return { t, cookie, s, month, addRec }
}

const aluguel = { title: 'Aluguel', amountCents: 150000, kind: 'expense', dayOfMonth: 10, startsOn: '2026-09-01' }

describe('recorrências', () => {
  it('dia 10 desde 2026-09: abrir 2026-11 cria set/out/nov uma vez cada; abrir de novo não duplica', async () => {
    const { t, month, addRec } = await setup()
    const r = await addRec(aluguel)
    await month('2026-11')
    await month('2026-11')
    const rows = await t.db.select().from(transactions).where(eq(transactions.recurrenceId, r.id))
    expect(rows.map((x) => x.recurrenceMonth).sort()).toEqual(['2026-09', '2026-10', '2026-11'])
    expect(rows.map((x) => x.date).sort()).toEqual(['2026-09-10', '2026-10-10', '2026-11-10'])
  })

  it('abrir 2027-02 não grava nada e devolve item projected', async () => {
    const { t, month, addRec } = await setup()
    await addRec(aluguel)
    const v = await month('2027-02')
    expect(await t.db.select().from(transactions)).toHaveLength(0)
    expect(v.transactions).toEqual([expect.objectContaining({ projected: true, date: '2027-02-10', amountCents: 150000, status: 'pending' })])
    expect(v.totals.expenseCents).toBe(150000)
  })

  it('editar o valor da recorrência muda a projeção', async () => {
    const { t, cookie, month, addRec } = await setup()
    const r = await addRec(aluguel)
    await t.req('PATCH', `/api/recurrences/${r.id}`, { cookie, body: { amountCents: 160000 } })
    expect((await month('2027-02')).transactions[0]!.amountCents).toBe(160000)
  })

  it('apagar ocorrência → skipped, não volta e não conta nos totais', async () => {
    const { t, cookie, month, addRec } = await setup()
    await addRec(aluguel)
    const v = await month('2026-11')
    const occ = v.transactions.find((x) => x.recurrenceMonth === '2026-11')!
    expect((await t.req('DELETE', `/api/transactions/${occ.id}`, { cookie })).status).toBe(204)
    const again = await month('2026-11')
    expect(again.transactions.some((x) => x.recurrenceMonth === '2026-11')).toBe(false)
    expect(again.totals.expenseCents).toBe(0)
    const [row] = await t.db.select().from(transactions).where(eq(transactions.id, occ.id))
    expect(row!.skipped).toBe(true)
  })

  it('dia 31 em fevereiro → 28', async () => {
    const { month, addRec } = await setup()
    await addRec({ ...aluguel, dayOfMonth: 31, startsOn: '2026-11-01' })
    expect((await month('2027-02')).transactions[0]!.date).toBe('2027-02-28')
  })
})

describe('faturas', () => {
  it('agrupam crédito por statementMonth: open antes do fechamento, closed depois, paid com tudo pago', async () => {
    const { t, cookie, s } = await setup()
    await t.req('POST', '/api/entries', { cookie, body: { text: '100 lanche nubank', clientId: 'a' } })
    await t.req('POST', '/api/entries', { cookie, body: { text: '50 uber nubank', clientId: 'b' } })
    const statementOf = async (tt: typeof t) => ((await (await tt.req('GET', '/api/months/2026-12', { cookie })).json()) as MonthView).statements
    expect(await statementOf(t)).toEqual([{ paymentMethodId: s.nubank.id, month: '2026-12', closingDate: '2026-11-28', dueDate: '2026-12-05', totalCents: 15000, status: 'open', paidAt: null, paidCents: null }])
    const after = await testApp({ db: t.db, now: () => new Date('2026-11-29T15:00:00Z') })
    expect((await statementOf(after))[0]!.status).toBe('closed')
  })

  it('POST /statements/nubank/2026-12/pay marca tudo paid', async () => {
    const { t, cookie, s } = await setup()
    const e = (await (await t.req('POST', '/api/entries', { cookie, body: { text: '1200 tv 10x nubank', clientId: 'a' } })).json()) as EntryResult
    await t.req('POST', '/api/entries', { cookie, body: { text: '100 lanche nubank', clientId: 'b' } })
    const res = await t.req('POST', `/api/statements/${s.nubank.id}/2026-12/pay`, { cookie })
    expect(res.status).toBe(200)
    expect(((await res.json()) as Statement)).toMatchObject({ status: 'paid', totalCents: 22000 })
    const rows = await t.db.select().from(transactions).where(eq(transactions.statementMonth, '2026-12'))
    expect(rows.every((r) => r.status === 'paid')).toBe(true)
    const second = await t.db.select().from(transactions).where(eq(transactions.id, e.transactions[1]!.id))
    expect(second[0]!.status).toBe('pending')
  })
})


describe('pagamento de fatura (rodada 2)', () => {
  it('parcial cria o saldo na fatura seguinte, que não entra nos totais; unpay reverte', async () => {
    const { t, cookie, s, month } = await setup()
    await t.req('POST', '/api/entries', { cookie, body: { text: '1000 lanche nubank', clientId: 'a' } })
    const pay = await t.req('POST', `/api/statements/${s.nubank.id}/2026-12/pay`, { cookie, body: { amountCents: 60000 } })
    expect(pay.status).toBe(200)
    expect((await pay.json()) as Statement).toMatchObject({ status: 'paid', totalCents: 100000, paidCents: 60000, paidAt: expect.any(String) })

    const jan = await month('2027-01')
    expect(jan.statements[0]).toMatchObject({ month: '2027-01', totalCents: 40000, status: 'open' })
    const carry = (await t.db.select().from(transactions).where(eq(transactions.carryover, true)))[0]!
    expect(carry).toMatchObject({ title: 'Saldo da fatura de dezembro', amountCents: 40000, statementMonth: '2027-01', status: 'pending', categoryId: null })
    const carryMonth = await month(carry.date.slice(0, 7))
    expect(carryMonth.transactions.find((x) => x.id === carry.id)).toMatchObject({ carryover: true })
    expect(carryMonth.totals.expenseCents).toBe(carryMonth.transactions.filter((x) => x.kind === 'expense' && !x.carryover).reduce((a, x) => a + x.amountCents, 0))

    const unpay = await t.req('POST', `/api/statements/${s.nubank.id}/2026-12/unpay`, { cookie })
    expect((await unpay.json()) as Statement).toMatchObject({ status: 'open', paidAt: null, paidCents: null })
    expect(await t.db.select().from(transactions).where(eq(transactions.carryover, true))).toHaveLength(0)
  })
})
