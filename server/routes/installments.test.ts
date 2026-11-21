import { describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import type { InstallmentSummary } from '../../shared/types.ts'
import { transactions } from '../db/schema.ts'
import { seedBasics } from '../test-seed.ts'
import { testApp } from '../test-utils.ts'

/** Hoje = 2026-11-21 em São Paulo. */
async function setup() {
  const base = await testApp()
  const cookie = await base.login()
  const s = await seedBasics(base, cookie)
  const t = await testApp({ db: base.db, now: () => new Date('2026-11-21T15:00:00Z') })
  const create = (body: object) => t.req('POST', '/api/installments', { cookie, body })
  return { t, cookie, s, create }
}

describe('parcelamentos por tabela', () => {
  it('12x desde 2026-08 (hoje 2026-11-21): fatura vencida → paga, resto pendente, soma = total, dia 1 de cada mês', async () => {
    const { t, cookie, s, create } = await setup()
    const res = await create({ title: 'Geladeira', paymentMethodId: s.nubank.id, amountCents: 360000, amountMode: 'total', firstMonth: '2026-08', count: 12 })
    expect(res.status).toBe(201)
    const sum = (await res.json()) as InstallmentSummary
    // Nubank fecha 28, vence 5: parcelas de ago/set/out venceram em set/out/nov 05; a de nov vence 05/12.
    expect(sum).toMatchObject({ paidCount: 3, totalCount: 12, firstMonth: '2026-08', lastMonth: '2027-07', paymentMethodId: s.nubank.id, remainingCents: 270000 })
    expect(sum.plan).toMatchObject({ title: 'Geladeira', totalCents: 360000, count: 12, firstDate: '2026-08-01' })
    expect(sum.items.map((i) => i.status)).toEqual([...Array(3).fill('paid'), ...Array(9).fill('pending')])
    expect(sum.items[0]).toMatchObject({ number: 1, date: '2026-08-01', statementMonth: '2026-09' })
    expect(sum.items[11]!.date).toBe('2027-07-01')

    const rows = await t.db.select().from(transactions).where(eq(transactions.installmentPlanId, sum.plan.id))
    expect(rows.reduce((acc, r) => acc + r.amountCents, 0)).toBe(360000)

    const list = (await (await t.req('GET', '/api/installments', { cookie })).json()) as InstallmentSummary[]
    expect(list).toHaveLength(1)
    expect(list[0]).toEqual(sum)
  })

  it("'each' multiplica o valor pela quantidade e lastMonth calcula a quantidade", async () => {
    const { s, create } = await setup()
    const sum = (await (await create({ title: 'Tv', paymentMethodId: s.nubank.id, amountCents: 12000, amountMode: 'each', firstMonth: '2026-11', lastMonth: '2027-08' })).json()) as InstallmentSummary
    expect(sum.totalCount).toBe(10)
    expect(sum.plan.totalCents).toBe(120000)
    expect(sum.items.every((i) => i.amountCents === 12000)).toBe(true)
  })

  it('PATCH muda título e categoria do plano e das parcelas', async () => {
    const { t, cookie, s, create } = await setup()
    const sum = (await (await create({ title: 'Tv', paymentMethodId: s.nubank.id, amountCents: 120000, amountMode: 'total', firstMonth: '2026-11', count: 10 })).json()) as InstallmentSummary
    const res = await t.req('PATCH', `/api/installments/${sum.plan.id}`, { cookie, body: { title: 'Tv da sala', categoryId: s.mercado.id } })
    expect(res.status).toBe(200)
    expect(((await res.json()) as InstallmentSummary).plan).toMatchObject({ title: 'Tv da sala', categoryId: s.mercado.id })
    const rows = await t.db.select().from(transactions).where(eq(transactions.installmentPlanId, sum.plan.id))
    expect(rows.every((r) => r.title === 'Tv da sala' && r.categoryId === s.mercado.id)).toBe(true)
  })
})
