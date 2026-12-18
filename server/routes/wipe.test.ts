import { describe, expect, it } from 'vitest'
import {
  apiTokens,
  categories,
  credentials,
  installmentPlans,
  parserMemory,
  paymentMethods,
  pushSubscriptions,
  recurrences,
  savingsBoxes,
  savingsSnapshots,
  sessions,
  settings,
  statementPayments,
  storyViews,
  transactions,
} from '../db/schema.ts'
import { seedBasics } from '../test-seed.ts'
import { testApp } from '../test-utils.ts'

describe('apagar tudo', () => {
  it('sem sessão → 401', async () => {
    const t = await testApp()
    expect((await t.req('DELETE', '/api/data')).status).toBe(401)
  })

  it('apaga os dados e mantém login, tokens, notificações e tema', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const s = await seedBasics(t, cookie)
    await t.req('PATCH', '/api/settings', { cookie, body: { theme: 'pimenta', reminderEnabled: true } })
    await t.req('POST', '/api/transactions', { cookie, body: { title: 'Mercado', amountCents: 4500, kind: 'expense', date: '2026-11-18', categoryId: s.mercado.id, paymentMethodId: s.nubank.id } })
    await t.req('POST', '/api/installments', { cookie, body: { title: 'Tênis', paymentMethodId: s.nubank.id, amountCents: 60000, amountMode: 'total', firstMonth: '2026-08', count: 3 } })
    await t.req('POST', '/api/recurrences', { cookie, body: { title: 'Aluguel', amountCents: 150000, kind: 'expense', dayOfMonth: 5, startsOn: '2026-11-01', paymentMethodId: s.pix.id } })
    const box = (await (await t.req('POST', '/api/savings/boxes', { cookie, body: { name: 'Viagem' } })).json()) as { id: string }
    await t.req('POST', `/api/savings/boxes/${box.id}/balance`, { cookie, body: { balanceCents: 10000 } })
    await t.req('POST', '/api/tokens', { cookie, body: { name: 'Bot' } })
    await t.db.insert(pushSubscriptions).values({ endpoint: 'https://push.example/abc', p256dh: 'k', auth: 'a' })
    await t.db.insert(storyViews).values({ storyKey: 'review:2026-11' })
    for (const table of [transactions, installmentPlans, recurrences, categories, paymentMethods, savingsBoxes, savingsSnapshots, storyViews]) {
      expect((await t.db.select().from(table)).length).toBeGreaterThan(0)
    }

    expect((await t.req('DELETE', '/api/data', { cookie })).status).toBe(204)

    for (const table of [transactions, installmentPlans, recurrences, statementPayments, categories, paymentMethods, savingsBoxes, savingsSnapshots, parserMemory, storyViews]) {
      expect(await t.db.select().from(table)).toEqual([])
    }
    expect(await t.db.select().from(credentials)).toHaveLength(1)
    expect((await t.db.select().from(sessions)).length).toBeGreaterThan(0)
    expect(await t.db.select().from(apiTokens)).toHaveLength(1)
    expect(await t.db.select().from(pushSubscriptions)).toHaveLength(1)
    const [cfg] = await t.db.select().from(settings)
    expect(cfg).toMatchObject({ theme: 'pimenta', reminderEnabled: true, defaultPaymentMethodId: null, defaultCreditCardId: null })

    // A sessão continua valendo e o app segue usável depois.
    expect((await t.req('GET', '/api/me', { cookie })).status).toBe(200)
    for (const path of ['/api/months/2026-11', '/api/stories', '/api/savings', '/api/installments', '/api/parser-context']) {
      expect((await t.req('GET', path, { cookie })).status, path).toBe(200)
    }
    expect((await t.req('POST', '/api/categories', { cookie, body: { name: 'Nova', color: '#000000' } })).status).toBe(201)
  })
})
