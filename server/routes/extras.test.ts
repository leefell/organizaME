import { describe, expect, it } from 'vitest'
import type { Story } from '../../shared/types.ts'
import { pushSubscriptions, transactions } from '../db/schema.ts'
import { seedBasics } from '../test-seed.ts'
import { testApp } from '../test-utils.ts'

describe('histórias', () => {
  it('GET /stories usa buildStories com dados reais e marca seen; POST seen é idempotente', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const s = await seedBasics(t, cookie)
    await t.req('POST', '/api/transactions', { cookie, body: { title: 'Coisa', amountCents: 4500, kind: 'expense', date: '2026-11-18', paymentMethodId: s.pix.id } })
    const stories = (await (await t.req('GET', '/api/stories', { cookie })).json()) as Story[]
    expect(stories.map((x) => x.kind)).toEqual(['yesterday', 'review'])
    expect(stories.every((x) => !x.seen)).toBe(true)
    const key = stories[0]!.key
    expect((await t.req('POST', `/api/stories/${encodeURIComponent(key)}/seen`, { cookie })).status).toBe(204)
    expect((await t.req('POST', `/api/stories/${encodeURIComponent(key)}/seen`, { cookie })).status).toBe(204)
    const again = (await (await t.req('GET', '/api/stories', { cookie })).json()) as Story[]
    expect(again.find((x) => x.key === key)!.seen).toBe(true)
  })
})

describe('lembrete (cron)', () => {
  // 20:00 em São Paulo = 23:00Z
  const at20h = () => new Date('2026-11-19T23:00:00Z')

  async function setup() {
    const base = await testApp()
    const cookie = await base.login()
    await base.req('PATCH', '/api/settings', { cookie, body: { reminderEnabled: true, reminderTime: '20:00' } })
    await base.db.insert(pushSubscriptions).values({ endpoint: 'https://push.example/abc', p256dh: 'k', auth: 'a' })
    const t = await testApp({ db: base.db, now: at20h })
    const cron = () => t.req('GET', '/api/cron/reminder', { headers: { authorization: 'Bearer cron-secret-de-teste' } })
    return { t, cookie, cron }
  }

  it('sem CRON_SECRET → 401', async () => {
    const { t } = await setup()
    expect((await t.req('GET', '/api/cron/reminder')).status).toBe(401)
    expect((await t.req('GET', '/api/cron/reminder', { headers: { authorization: 'Bearer errado' } })).status).toBe(401)
  })

  it('no horário configurado e sem lançamento hoje → chama o enviador de push', async () => {
    const { t, cron } = await setup()
    expect((await cron()).status).toBe(200)
    expect(t.pushes).toHaveLength(1)
    expect(t.pushes[0]!.payload.body).toBe('Lançou o almoço de hoje?')
  })

  it('com lançamento hoje → não chama', async () => {
    const { t, cron } = await setup()
    await t.db.insert(transactions).values({ title: 'Almoço', amountCents: 3200, kind: 'expense', date: '2026-11-19', status: 'paid', createdAt: new Date('2026-11-19T15:00:00Z') })
    await cron()
    expect(t.pushes).toHaveLength(0)
  })
})

describe('exportação', () => {
  it('CSV com cabeçalho do plano, valor 32,00 e proteção contra fórmula', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const s = await seedBasics(t, cookie)
    await t.req('POST', '/api/entries', { cookie, body: { text: '32 almoço', clientId: 'a', overrides: { categoryId: s.comerFora.id } } })
    await t.req('POST', '/api/transactions', { cookie, body: { title: '=HYPERLINK("x")', amountCents: 100, kind: 'expense', date: '2026-11-18' } })
    const res = await t.req('GET', '/api/export.csv', { cookie })
    expect(res.headers.get('content-type')).toContain('text/csv')
    const bytes = new Uint8Array(await res.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const lines = new TextDecoder().decode(bytes).trim().split('\r\n')
    expect(lines[0]).toBe('data,titulo,valor,tipo,categoria,forma,status')
    expect(lines).toContain('2026-11-19,Almoço,"32,00",despesa,Comer fora,Pix,pago')
    expect(lines).toContain(`2026-11-18,"'=HYPERLINK(""x"")","1,00",despesa,,,pago`)
  })
})
