import type { MiddlewareHandler } from 'hono'
import { fail, type HonoEnv } from '../http.ts'

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Mutação com Origin diferente de ORIGIN → 403. Sem Origin (bot com bearer, curl) passa; o cookie é SameSite=Lax. */
export const originGuard: MiddlewareHandler<HonoEnv> = async (c, next) => {
  if (!SAFE.has(c.req.method)) {
    const origin = c.req.header('origin')
    if (origin && origin !== c.get('deps').env.ORIGIN) return fail(c, 403, 'bad_origin')
  }
  await next()
}
