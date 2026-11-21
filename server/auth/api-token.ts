import { and, eq, isNull } from 'drizzle-orm'
import type { MiddlewareHandler } from 'hono'
import { apiTokens } from '../db/schema.ts'
import { fail, type HonoEnv } from '../http.ts'
import { randomToken, sha256 } from './crypto.ts'
import { resolveSession } from './session.ts'

export const newApiToken = () => `om_${randomToken()}`

/** Só `Authorization: Bearer <token>` (rota do bot). Cookie não vale aqui. */
export const requireBearer: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '')
  if (!m) return fail(c, 401, 'unauthorized')
  const { db, now } = c.get('deps')
  const [row] = await db
    .update(apiTokens)
    .set({ lastUsedAt: now() })
    .where(and(eq(apiTokens.tokenHash, sha256(m[1]!)), isNull(apiTokens.revokedAt)))
    .returning({ id: apiTokens.id })
  if (!row) return fail(c, 401, 'unauthorized')
  c.set('apiTokenId', row.id)
  await next()
}

export const requireSessionOrBearer: MiddlewareHandler<HonoEnv> = async (c, next) => {
  if (c.req.header('authorization')) return requireBearer(c, next)
  const id = await resolveSession(c)
  if (!id) return fail(c, 401, 'unauthorized')
  c.set('sessionId', id)
  await next()
}
