import { describe, expect, it } from 'vitest'
import type { MonthView, Statement } from '../../shared/types.ts'
import { seedBasics } from '../test-seed.ts'
import { testApp } from '../test-utils.ts'

/** Hoje = 2026-11-19 em São Paulo (TEST_NOW). Nubank fecha 28, vence 5. */
async function setup() {
  const t = await testApp()
  const cookie = await t.login()
  const s = await seedBasics(t, cookie)
  const post = (body: object) => t.req('POST', '/api/imports', { cookie, body })
  const month = async (m: string) => (await (await t.req('GET', `/api/months/${m}`, { cookie })).json()) as MonthView
  return { t, cookie, s, post, month }
}

const item = (over: object) => ({ clientId: 'k1', title: 'Padaria', amountCents: 1250, kind: 'expense', date: '2026-11-03', ...over })

describe('POST /imports', () => {
  it('fatura do cartão: tudo vai para a fatura escolhida; estorno reduz o total; reimportar não duplica', async () => {
    const { s, post, month } = await setup()
    const body = {
      paymentMethodId: s.nubank.id,
      statementMonth: '2026-12',
      items: [
        item({ clientId: 'nu-cartao:a', categoryId: s.mercado.id, title: 'Mercado Bom Preço', amountCents: 23147 }),
        // Comprada depois do fechamento (28/11): pelo dia iria para janeiro, mas o arquivo diz dezembro.
        item({ clientId: 'nu-cartao:b', date: '2026-11-29', amountCents: 1000 }),
        item({ clientId: 'nu-cartao:c', title: 'Estorno de "Loja"', kind: 'income', amountCents: 5990, adjustment: true }),
      ],
    }
    const res = await post(body)
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ created: 3, skipped: 0 })

    const nov = await month('2026-11')
    const imported = nov.transactions.filter((t) => t.clientId?.startsWith('nu-cartao:'))
    expect(imported.every((t) => t.statementMonth === '2026-12' && t.status === 'pending')).toBe(true)
    expect(imported.find((t) => t.clientId === 'nu-cartao:c')).toMatchObject({ kind: 'income', adjustment: true })
    const dec = await month('2026-12')
    const st = dec.statements.find((x: Statement) => x.paymentMethodId === s.nubank.id)!
    expect(st.totalCents).toBeGreaterThanOrEqual(23147 + 1000 - 5990)

    expect(await (await post(body)).json()).toEqual({ created: 0, skipped: 3 })
  })

  it('extrato da conta: entrada vira receita, saída vira despesa, pagas (datas passadas)', async () => {
    const { s, post, month } = await setup()
    const res = await post({
      paymentMethodId: s.pix.id,
      items: [item({ clientId: 'nu-conta:1', title: 'Pix de Empresa', kind: 'income', amountCents: 650000 }), item({ clientId: 'nu-conta:2' })],
    })
    expect(await res.json()).toEqual({ created: 2, skipped: 0 })
    const nov = await month('2026-11')
    const rows = nov.transactions.filter((t) => t.clientId?.startsWith('nu-conta:'))
    expect(rows.map((t) => [t.kind, t.status, t.statementMonth])).toEqual(
      expect.arrayContaining([
        ['income', 'paid', null],
        ['expense', 'paid', null],
      ]),
    )
  })

  it('recusa fatura em forma que não é crédito, categoria desconhecida e chaves repetidas', async () => {
    const { s, post } = await setup()
    expect((await post({ paymentMethodId: s.pix.id, statementMonth: '2026-12', items: [item({})] })).status).toBe(422)
    expect((await post({ paymentMethodId: s.pix.id, items: [item({ categoryId: '00000000-0000-0000-0000-000000000000' })] })).status).toBe(422)
    expect((await post({ paymentMethodId: s.pix.id, items: [item({ categoryId: 'nao-existe' })] })).status).toBe(422)
    expect((await post({ paymentMethodId: s.pix.id, items: [item({}), item({})] })).status).toBe(422)
  })
})
