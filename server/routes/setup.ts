import { Hono } from 'hono'
import { setupBodySchema } from '../../shared/schemas.ts'
import { safeEqual } from '../auth/crypto.ts'
import { hashPassword } from '../auth/password.ts'
import { setupAttemptLimited } from '../auth/rate-limit.ts'
import { credentials } from '../db/schema.ts'
import { fail, validate, type HonoEnv } from '../http.ts'

/** Primeiro acesso: define a senha com o SETUP_TOKEN do ambiente. Público. */
export const setupRoutes = new Hono<HonoEnv>()
  .get('/status', async (c) => {
    const rows = await c.get('deps').db.select({ id: credentials.id }).from(credentials)
    return c.json({ needsSetup: rows.length === 0 })
  })
  .post('/', validate('json', setupBodySchema), async (c) => {
    const { db, env, now, passwordCost } = c.get('deps')
    // Conta a tentativa antes de checar o token: o SETUP_TOKEN não pode ser adivinhado por força bruta.
    if (await setupAttemptLimited(db, c, now())) return fail(c, 429, 'too_many_attempts')
    const { setupToken, password } = c.req.valid('json')
    if (!env.SETUP_TOKEN || !safeEqual(setupToken, env.SETUP_TOKEN)) return fail(c, 403, 'forbidden')
    const inserted = await db
      .insert(credentials)
      .values({ id: 1, passwordHash: await hashPassword(password, passwordCost) })
      .onConflictDoNothing()
      .returning({ id: credentials.id })
    if (inserted.length === 0) return fail(c, 403, 'already_configured')
    return c.body(null, 204)
  })
