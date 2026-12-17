import { describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { apiTokens, sessions, webauthnChallenges } from '../db/schema.ts'
import { sha256 } from '../auth/crypto.ts'
import { cookieFrom, TEST_NOW, TEST_PASSWORD, testApp } from '../test-utils.ts'
import type { HonoEnv } from '../http.ts'

vi.mock('@simplewebauthn/server', async (orig) => ({
  ...(await orig<typeof import('@simplewebauthn/server')>()),
  verifyRegistrationResponse: vi.fn(async () => ({
    verified: true,
    registrationInfo: {
      credential: { id: 'cred-1', publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ['internal'] },
      credentialDeviceType: 'multiDevice',
      credentialBackedUp: true,
    },
  })),
  verifyAuthenticationResponse: vi.fn(async () => ({ verified: true, authenticationInfo: { newCounter: 1 } })),
}))

const clientData = (challenge: string) => Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: 'http://localhost:5173' })).toString('base64url')
const credential = (challenge: string, id = 'cred-1') => ({ id, rawId: id, type: 'public-key', response: { clientDataJSON: clientData(challenge) } })

describe('setup', () => {
  it('token errado → 403; ok → 204; segundo setup → 403', async () => {
    const { req } = await testApp()
    expect((await req('POST', '/api/setup', { body: { setupToken: 'errado', password: TEST_PASSWORD } })).status).toBe(403)
    expect(await (await req('GET', '/api/setup/status')).json()).toEqual({ needsSetup: true })
    expect((await req('POST', '/api/setup', { body: { setupToken: 'setup-token-de-teste', password: TEST_PASSWORD } })).status).toBe(204)
    expect((await req('POST', '/api/setup', { body: { setupToken: 'setup-token-de-teste', password: 'outra-senha-123' } })).status).toBe(403)
    expect(await (await req('GET', '/api/setup/status')).json()).toEqual({ needsSetup: false })
  })

  it('6ª tentativa de setup do mesmo IP em 15 min → 429 sem checar o token', async () => {
    const { req } = await testApp()
    for (let i = 0; i < 5; i++) expect((await req('POST', '/api/setup', { body: { setupToken: `chute-${i}`, password: TEST_PASSWORD } })).status).toBe(403)
    expect((await req('POST', '/api/setup', { body: { setupToken: 'setup-token-de-teste', password: TEST_PASSWORD } })).status).toBe(429)
    expect(await (await req('GET', '/api/setup/status')).json()).toEqual({ needsSetup: true })
  })
})

describe('login e sessão', () => {
  it('senha errada → 401; 6ª tentativa em 15 min → 429, persistido no banco', async () => {
    const t = await testApp()
    await t.req('POST', '/api/setup', { body: { setupToken: 'setup-token-de-teste', password: TEST_PASSWORD } })
    for (let i = 0; i < 5; i++) expect((await t.req('POST', '/api/auth/login', { body: { password: 'errada' } })).status).toBe(401)
    expect((await t.req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD } })).status).toBe(429)
    const again = await testApp({ db: t.db })
    expect((await again.req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD } })).status).toBe(429)
    const later = await testApp({ db: t.db, now: () => new Date(TEST_NOW.getTime() + 16 * 60_000) })
    expect((await later.req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD } })).status).toBe(204)
  })

  it('login ok → cookie HttpOnly; Secure; SameSite=Lax; Path=/', async () => {
    const t = await testApp()
    await t.req('POST', '/api/setup', { body: { setupToken: 'setup-token-de-teste', password: TEST_PASSWORD } })
    const res = await t.req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD } })
    expect(res.status).toBe(204)
    const set = res.headers.get('set-cookie')!
    expect(set).toMatch(/^om_session=[A-Za-z0-9_-]{43};/)
    expect(set).toContain('HttpOnly')
    expect(set).toContain('Secure')
    expect(set).toContain('SameSite=Lax')
    expect(set).toContain('Path=/')
    const token = cookieFrom(res).split('=')[1]!
    const rows = await t.db.select().from(sessions)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.tokenHash).toBe(sha256(token))
  })

  it('GET /me sem cookie → 401, com → 200', async () => {
    const t = await testApp()
    expect((await t.req('GET', '/api/me')).status).toBe(401)
    const cookie = await t.login()
    const res = await t.req('GET', '/api/me', { cookie })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ authenticated: true })
  })

  it('logout apaga a sessão no banco e /me volta 401', async () => {
    const t = await testApp()
    const cookie = await t.login()
    expect((await t.req('POST', '/api/auth/logout', { cookie })).status).toBe(204)
    expect(await t.db.select().from(sessions)).toHaveLength(0)
    expect((await t.req('GET', '/api/me', { cookie })).status).toBe(401)
  })

  it('sessão vencida → 401; uso renova expires_at (30 dias deslizantes)', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const day = 86_400_000
    const in20 = await testApp({ db: t.db, now: () => new Date(TEST_NOW.getTime() + 20 * day) })
    expect((await in20.req('GET', '/api/me', { cookie })).status).toBe(200)
    const [row] = await t.db.select().from(sessions)
    expect(row!.expiresAt.getTime()).toBe(TEST_NOW.getTime() + 50 * day)
    const in49 = await testApp({ db: t.db, now: () => new Date(TEST_NOW.getTime() + 49 * day) })
    expect((await in49.req('GET', '/api/me', { cookie })).status).toBe(200)
    const in80 = await testApp({ db: t.db, now: () => new Date(TEST_NOW.getTime() + 80 * day) })
    expect((await in80.req('GET', '/api/me', { cookie })).status).toBe(401)
  })

  it('mutação com Origin diferente de ORIGIN → 403', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const res = await t.req('POST', '/api/tokens', { cookie, body: { name: 'bot' }, headers: { origin: 'https://evil.example' } })
    expect(res.status).toBe(403)
  })
})

describe('tokens de API', () => {
  it('criado uma vez em claro, guardado em sha256, revogado → 401', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const res = await t.req('POST', '/api/tokens', { cookie, body: { name: 'bot' } })
    expect(res.status).toBe(201)
    const created = (await res.json()) as { id: string; token: string }
    const [row] = await t.db.select().from(apiTokens).where(eq(apiTokens.id, created.id))
    expect(row!.tokenHash).toBe(sha256(created.token))
    const list = (await (await t.req('GET', '/api/tokens', { cookie })).json()) as Record<string, unknown>[]
    expect(list[0]).not.toHaveProperty('token')

    // requireBearer: provado aqui com uma rota de teste; /v1/entries chega na A6.
    const { Hono } = await import('hono')
    const { requireBearer } = await import('../auth/api-token.ts')
    const probe = new Hono<HonoEnv>()
      .use(async (c, next) => {
        c.set('deps', t.deps)
        await next()
      })
      .get('/check', requireBearer, (c) => c.json({ ok: true }))
    const bearer = { headers: { authorization: `Bearer ${created.token}` } }
    expect((await probe.request('/check', bearer)).status).toBe(200)
    expect((await t.req('DELETE', `/api/tokens/${created.id}`, { cookie })).status).toBe(204)
    expect((await probe.request('/check', bearer)).status).toBe(401)
    expect((await probe.request('/check', { headers: { cookie } })).status).toBe(401)
  })
})

describe('passkeys', () => {
  it('options salvam o challenge e ele só pode ser consumido uma vez', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const opts = (await (await t.req('POST', '/api/auth/passkey/register/options', { cookie })).json()) as { challenge: string }
    expect(await t.db.select().from(webauthnChallenges)).toHaveLength(1)
    const body = { response: credential(opts.challenge), name: 'iPhone' }
    expect((await t.req('POST', '/api/auth/passkey/register/verify', { cookie, body })).status).toBe(204)
    expect(await t.db.select().from(webauthnChallenges)).toHaveLength(0)
    expect((await t.req('POST', '/api/auth/passkey/register/verify', { cookie, body })).status).toBe(400)
    const list = (await (await t.req('GET', '/api/auth/passkeys', { cookie })).json()) as { id: string; name: string }[]
    expect(list).toEqual([expect.objectContaining({ id: 'cred-1', name: 'iPhone' })])
  })

  it('login por passkey (verify com mock da lib) cria sessão; challenge reusado → 401', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const reg = (await (await t.req('POST', '/api/auth/passkey/register/options', { cookie })).json()) as { challenge: string }
    await t.req('POST', '/api/auth/passkey/register/verify', { cookie, body: { response: credential(reg.challenge) } })

    const opts = (await (await t.req('POST', '/api/auth/passkey/login/options')).json()) as { challenge: string }
    const res = await t.req('POST', '/api/auth/passkey/login/verify', { body: { response: credential(opts.challenge) } })
    expect(res.status).toBe(204)
    expect((await t.req('GET', '/api/me', { cookie: cookieFrom(res) })).status).toBe(200)
    expect((await t.req('POST', '/api/auth/passkey/login/verify', { body: { response: credential(opts.challenge) } })).status).toBe(401)
  })
})

describe('troca de senha', () => {
  it('exige sessão e a senha atual; troca, encerra as outras sessões e a senha antiga deixa de valer', async () => {
    const t = await testApp()
    const current = await t.login()
    const other = cookieFrom(await t.req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD } }))
    const body = { currentPassword: TEST_PASSWORD, newPassword: 'senha-nova-456' }

    expect((await t.req('POST', '/api/auth/password', { body })).status).toBe(401)
    expect((await t.req('POST', '/api/auth/password', { cookie: current, body: { ...body, currentPassword: 'errada' } })).status).toBe(403)
    expect((await t.req('POST', '/api/auth/password', { cookie: current, body })).status).toBe(204)

    expect((await t.req('GET', '/api/me', { cookie: current })).status).toBe(200)
    expect((await t.req('GET', '/api/me', { cookie: other })).status).toBe(401)
    expect((await t.req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD } })).status).toBe(401)
    expect((await t.req('POST', '/api/auth/login', { body: { password: 'senha-nova-456' } })).status).toBe(204)
  })
})

describe('headers globais', () => {
  it('CSP, HSTS, nosniff e Referrer-Policy', async () => {
    const { req } = await testApp()
    const res = await req('GET', '/api/health')
    expect(res.headers.get('content-security-policy')).toBe(
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'",
    )
    expect(res.headers.get('strict-transport-security')).toContain('max-age=')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('referrer-policy')).toBe('same-origin')
  })
})


describe('revisão final (Peneira)', () => {
  it('50 logins errados em paralelo: no máximo 5 chegam a checar a senha', async () => {
    const t = await testApp()
    await t.req('POST', '/api/setup', { body: { setupToken: 'setup-token-de-teste', password: TEST_PASSWORD } })
    const res = await Promise.all(Array.from({ length: 50 }, () => t.req('POST', '/api/auth/login', { body: { password: 'errada' } })))
    const statuses = res.map((r) => r.status)
    expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(5)
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(45)
  })

  it('limite global: 20 falhas de IPs diferentes bloqueiam o 21º IP', async () => {
    const t = await testApp()
    await t.req('POST', '/api/setup', { body: { setupToken: 'setup-token-de-teste', password: TEST_PASSWORD } })
    for (let i = 0; i < 20; i++) {
      await t.req('POST', '/api/auth/login', { body: { password: 'errada' }, headers: { 'x-forwarded-for': `10.0.0.${i}` } })
    }
    const res = await t.req('POST', '/api/auth/login', { body: { password: TEST_PASSWORD }, headers: { 'x-forwarded-for': '10.0.1.1' } })
    expect(res.status).toBe(429)
  })

  it('limite global de senha não bloqueia o login por passkey (dono não fica trancado para fora)', async () => {
    const t = await testApp()
    const cookie = await t.login()
    const reg = (await (await t.req('POST', '/api/auth/passkey/register/options', { cookie })).json()) as { challenge: string }
    await t.req('POST', '/api/auth/passkey/register/verify', { cookie, body: { response: credential(reg.challenge) } })
    for (let i = 0; i < 25; i++) {
      await t.req('POST', '/api/auth/login', { body: { password: 'errada' }, headers: { 'x-forwarded-for': `10.0.2.${i}` } })
    }
    const opts = (await (await t.req('POST', '/api/auth/passkey/login/options', { headers: { 'x-forwarded-for': '10.0.3.1' } })).json()) as { challenge: string }
    const res = await t.req('POST', '/api/auth/passkey/login/verify', { body: { response: credential(opts.challenge) }, headers: { 'x-forwarded-for': '10.0.3.1' } })
    expect(res.status).toBe(204)
  })

  it('options de passkey: apaga challenges vencidos e limita por IP', async () => {
    const t = await testApp()
    await t.db.insert(webauthnChallenges).values({ challenge: 'velho', purpose: 'login', expiresAt: new Date(TEST_NOW.getTime() - 1000) })
    for (let i = 0; i < 20; i++) expect((await t.req('POST', '/api/auth/passkey/login/options')).status).toBe(200)
    const rows = await t.db.select().from(webauthnChallenges)
    expect(rows.some((r) => r.challenge === 'velho')).toBe(false)
    expect(rows).toHaveLength(20)
    expect((await t.req('POST', '/api/auth/passkey/login/options')).status).toBe(429)
  })

  it('Origin do preview (VERCEL_URL e VERCEL_BRANCH_URL) é aceita; outra continua 403', async () => {
    const t = await testApp({ env: { VERCEL_URL: 'organizame-abc123.vercel.app', VERCEL_BRANCH_URL: 'organizame-git-rebuild.vercel.app' } })
    const cookie = await t.login()
    const post = (origin: string) => t.req('POST', '/api/tokens', { cookie, body: { name: 'bot' }, headers: { origin } })
    expect((await post('https://organizame-abc123.vercel.app')).status).toBe(201)
    expect((await post('https://organizame-git-rebuild.vercel.app')).status).toBe(201)
    expect((await post('https://outro.vercel.app')).status).toBe(403)
  })
})
