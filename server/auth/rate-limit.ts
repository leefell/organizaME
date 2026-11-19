import { eq } from 'drizzle-orm'
import type { Context } from 'hono'
import { rateLimits } from '../db/schema.ts'
import type { Db } from '../db/types.ts'

export const LOGIN_MAX_FAILURES = 5
export const LOGIN_WINDOW_MS = 15 * 60_000

/** IP do cliente (a Vercel preenche x-forwarded-for). */
export function clientIp(c: Context): string {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'unknown'
}

/** true se a chave já atingiu o limite dentro da janela. Persistido no Postgres. */
export async function isLimited(db: Db, key: string, now: Date, max = LOGIN_MAX_FAILURES, windowMs = LOGIN_WINDOW_MS): Promise<boolean> {
  const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, key))
  return !!row && now.getTime() - row.windowStart.getTime() < windowMs && row.count >= max
}

export async function recordFailure(db: Db, key: string, now: Date, windowMs = LOGIN_WINDOW_MS): Promise<void> {
  const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, key))
  if (!row || now.getTime() - row.windowStart.getTime() >= windowMs) {
    await db
      .insert(rateLimits)
      .values({ key, windowStart: now, count: 1 })
      .onConflictDoUpdate({ target: rateLimits.key, set: { windowStart: now, count: 1 } })
  } else {
    await db.update(rateLimits).set({ count: row.count + 1 }).where(eq(rateLimits.key, key))
  }
}

export async function resetLimit(db: Db, key: string): Promise<void> {
  await db.delete(rateLimits).where(eq(rateLimits.key, key))
}
