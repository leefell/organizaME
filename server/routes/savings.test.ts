import { describe, expect, it } from 'vitest'
import type { SavingsBox, SavingsOverview } from '../../shared/types.ts'
import { testApp } from '../test-utils.ts'

describe('/savings', () => {
  it('mesmo dia substitui o saldo; DELETE arquiva e a caixinha sai do total', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const create = async (name: string) => (await (await t.req('POST', '/api/savings/boxes', { cookie, body: { name, emoji: '🏖️' } })).json()) as SavingsBox
    const viagem = await create('Viagem')
    const reserva = await create('Reserva')
    await t.req('POST', `/api/savings/boxes/${viagem.id}/balance`, { cookie, body: { balanceCents: 10000 } })
    await t.req('POST', `/api/savings/boxes/${viagem.id}/balance`, { cookie, body: { balanceCents: 20000 } })
    await t.req('POST', `/api/savings/boxes/${reserva.id}/balance`, { cookie, body: { balanceCents: 50000, recordedOn: '2026-11-01' } })
    const get = async () => (await (await t.req('GET', '/api/savings', { cookie })).json()) as SavingsOverview

    const o = await get()
    expect(o.totalCents).toBe(70000)
    expect(o.boxes.find((b) => b.id === viagem.id)).toMatchObject({ balanceCents: 20000, updatedOn: '2026-11-19' })
    expect(o.history).toEqual([{ date: '2026-11-01', totalCents: 50000 }, { date: '2026-11-19', totalCents: 70000 }])

    expect((await t.req('DELETE', `/api/savings/boxes/${reserva.id}`, { cookie })).status).toBe(204)
    expect((await get()).totalCents).toBe(20000)
  })
})
