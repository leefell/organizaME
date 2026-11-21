import { eq, sql } from 'drizzle-orm'
import type { Context } from 'hono'
import { rateLimits } from '../db/schema.ts'
import type { Db } from '../db/types.ts'

export const LOGIN_WINDOW_MS = 15 * 60_000
/** Tentativas por IP na janela. */
export const LOGIN_MAX_PER_IP = 5
/** Tentativas somadas de todos os IPs (trocar de IP é trivial e só existe uma senha). */
export const LOGIN_MAX_GLOBAL = 20
export const LOGIN_GLOBAL_KEY = 'login:all'
/** Pedidos públicos de options de passkey por IP na janela. */
export const PASSKEY_OPTIONS_MAX_PER_IP = 20

/** IP do cliente (a Vercel preenche x-forwarded-for). */
export function clientIp(c: Context): string {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'unknown'
}

/**
 * Soma 1 à chave de forma atômica (upsert com count+1 RETURNING) e devolve a contagem na janela.
 * Janela vencida recomeça em 1. Chamado ANTES de checar a senha: requisições em paralelo não passam
 * todas pela checagem antes da primeira falha ser gravada.
 */
export async function hit(db: Db, key: string, now: Date, windowMs = LOGIN_WINDOW_MS): Promise<number> {
  const expired = sql`${rateLimits.windowStart} <= ${new Date(now.getTime() - windowMs)}`
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart: now, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then ${now} else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count })
  return row!.count
}

/** Conta uma tentativa de login (por IP e global). true = passou de um dos limites → 429 sem checar senha. */
export async function loginAttemptLimited(db: Db, c: Context, now: Date): Promise<boolean> {
  const perIp = await hit(db, `login:${clientIp(c)}`, now)
  const global = await hit(db, LOGIN_GLOBAL_KEY, now)
  return perIp > LOGIN_MAX_PER_IP || global > LOGIN_MAX_GLOBAL
}

/** Login ok: zera o contador do IP e devolve a tentativa ao global (o global conta só falhas). */
export async function loginSucceeded(db: Db, c: Context): Promise<void> {
  await db.delete(rateLimits).where(eq(rateLimits.key, `login:${clientIp(c)}`))
  await db
    .update(rateLimits)
    .set({ count: sql`greatest(${rateLimits.count} - 1, 0)` })
    .where(eq(rateLimits.key, LOGIN_GLOBAL_KEY))
}
