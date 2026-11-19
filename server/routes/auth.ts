import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import { desc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'
import { idParamSchema, loginBodySchema, passkeyLoginVerifyBodySchema, passkeyRegisterVerifyBodySchema } from '../../shared/schemas.ts'
import { sha256 } from '../auth/crypto.ts'
import { authenticationOptions, registrationOptions, verifyAuthentication, verifyRegistration } from '../auth/passkey.ts'
import { verifyPassword } from '../auth/password.ts'
import { clientIp, isLimited, recordFailure, resetLimit } from '../auth/rate-limit.ts'
import { clearSessionCookie, requireSession, SESSION_COOKIE, startSession } from '../auth/session.ts'
import { credentials, passkeys, sessions } from '../db/schema.ts'
import { fail, validate, type HonoEnv } from '../http.ts'

const iso = (d: Date | null) => (d ? d.toISOString() : null)
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s)

/** Rotas públicas: login por senha, logout e login por passkey. */
export const authPublicRoutes = new Hono<HonoEnv>()
  .post('/login', validate('json', loginBodySchema), async (c) => {
    const { db, now } = c.get('deps')
    const key = `login:${clientIp(c)}`
    const t = now()
    if (await isLimited(db, key, t)) return fail(c, 429, 'too_many_attempts')
    const [cred] = await db.select().from(credentials)
    const ok = !!cred && (await verifyPassword(c.req.valid('json').password, cred.passwordHash))
    if (!ok) {
      await recordFailure(db, key, t)
      return fail(c, 401, 'invalid_credentials')
    }
    await resetLimit(db, key)
    await startSession(c)
    return c.body(null, 204)
  })
  .post('/logout', async (c) => {
    const token = getCookie(c, SESSION_COOKIE)
    if (token) await c.get('deps').db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)))
    clearSessionCookie(c)
    return c.body(null, 204)
  })
  .post('/passkey/login/options', async (c) => {
    const { db, env, now } = c.get('deps')
    return c.json(await authenticationOptions(db, env, now()))
  })
  .post('/passkey/login/verify', validate('json', passkeyLoginVerifyBodySchema), async (c) => {
    const { db, env, now } = c.get('deps')
    const key = `login:${clientIp(c)}`
    if (await isLimited(db, key, now())) return fail(c, 429, 'too_many_attempts')
    const response = c.req.valid('json').response as unknown as AuthenticationResponseJSON
    const ok = await verifyAuthentication(db, env, now(), response).catch(() => false)
    if (!ok) {
      await recordFailure(db, key, now())
      return fail(c, 401, 'invalid_credentials')
    }
    await resetLimit(db, key)
    await startSession(c)
    return c.body(null, 204)
  })

/** Rotas com sessão: cadastro de passkey, listas e revogação de passkeys e sessões. */
export const authPrivateRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .post('/passkey/register/options', async (c) => {
    const { db, env, now } = c.get('deps')
    return c.json(await registrationOptions(db, env, now()))
  })
  .post('/passkey/register/verify', validate('json', passkeyRegisterVerifyBodySchema), async (c) => {
    const { db, env, now } = c.get('deps')
    const body = c.req.valid('json')
    const response = body.response as unknown as RegistrationResponseJSON
    const ok = await verifyRegistration(db, env, now(), response, body.name).catch(() => false)
    return ok ? c.body(null, 204) : fail(c, 400, 'passkey_not_verified')
  })
  .get('/passkeys', async (c) => {
    const rows = await c.get('deps').db.select().from(passkeys).orderBy(desc(passkeys.createdAt))
    return c.json(rows.map((p) => ({ id: p.id, name: p.name, createdAt: p.createdAt.toISOString(), lastUsedAt: iso(p.lastUsedAt) })))
  })
  .delete('/passkeys/:id', validate('param', idParamSchema), async (c) => {
    await c.get('deps').db.delete(passkeys).where(eq(passkeys.id, c.req.valid('param').id))
    return c.body(null, 204)
  })
  .get('/sessions', async (c) => {
    const current = c.get('sessionId')
    const rows = await c.get('deps').db.select().from(sessions).orderBy(desc(sessions.lastSeenAt))
    return c.json(
      rows.map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        createdAt: s.createdAt.toISOString(),
        lastSeenAt: s.lastSeenAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        current: s.id === current,
      })),
    )
  })
  .delete('/sessions/:id', validate('param', idParamSchema), async (c) => {
    const { id } = c.req.valid('param')
    if (isUuid(id)) await c.get('deps').db.delete(sessions).where(eq(sessions.id, id))
    if (id === c.get('sessionId')) clearSessionCookie(c)
    return c.body(null, 204)
  })
