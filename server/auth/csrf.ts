import type { MiddlewareHandler } from 'hono'
import { allowedOrigins } from '../env.ts'
import { fail, type HonoEnv } from '../http.ts'

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Mutação com Origin fora da lista (ORIGIN e, nos previews da Vercel, as URLs do deploy) → 403.
 * Sem Origin (bot com bearer, curl) passa; o cookie é SameSite=Lax.
 */
export const originGuard: MiddlewareHandler<HonoEnv> = async (c, next) => {
  if (!SAFE.has(c.req.method)) {
    const origin = c.req.header('origin')
    if (origin && !allowedOrigins(c.get('deps').env).includes(origin)) return fail(c, 403, 'bad_origin')
  }
  await next()
}
