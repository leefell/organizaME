import { and, eq, gt } from 'drizzle-orm'
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { sessions } from '../db/schema.ts'
import { fail, type HonoEnv } from '../http.ts'
import { randomToken, sha256 } from './crypto.ts'

export const SESSION_COOKIE = 'om_session'
export const SESSION_DAYS = 30
const SESSION_MS = SESSION_DAYS * 86_400_000

function writeCookie(c: Context, token: string) {
  setCookie(c, SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAge: SESSION_MS / 1000 })
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true })
}

/** Cria a sessão no banco (só o hash do token) e grava o cookie. */
export async function startSession(c: Context<HonoEnv>): Promise<void> {
  const { db, now } = c.get('deps')
  const token = randomToken()
  const t = now()
  await db.insert(sessions).values({
    tokenHash: sha256(token),
    userAgent: c.req.header('user-agent')?.slice(0, 300) ?? null,
    createdAt: t,
    lastSeenAt: t,
    expiresAt: new Date(t.getTime() + SESSION_MS),
  })
  writeCookie(c, token)
}

/** Sessão válida do cookie, com expiração deslizante (renova banco e cookie a cada uso). */
export async function resolveSession(c: Context<HonoEnv>): Promise<string | null> {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) return null
  const { db, now } = c.get('deps')
  const t = now()
  const [row] = await db
    .update(sessions)
    .set({ lastSeenAt: t, expiresAt: new Date(t.getTime() + SESSION_MS) })
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, t)))
    .returning({ id: sessions.id })
  if (!row) return null
  writeCookie(c, token)
  return row.id
}

export const requireSession: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const id = await resolveSession(c)
  if (!id) return fail(c, 401, 'unauthorized')
  c.set('sessionId', id)
  await next()
}
