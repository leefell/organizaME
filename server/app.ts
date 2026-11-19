import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { fail, type AppDeps, type HonoEnv } from './http.ts'

export type { AppDeps } from './http.ts'

export function createApp(deps: AppDeps): Hono<HonoEnv> {
  const app = new Hono<HonoEnv>().basePath('/api')

  app.use(async (c, next) => {
    c.set('deps', deps)
    await next()
  })

  app.get('/health', (c) => c.json({ ok: true }))

  app.notFound((c) => fail(c, 404, 'not_found'))
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse()
    console.error('[api] erro não tratado', err)
    return fail(c, 500, 'internal_error')
  })

  return app
}
