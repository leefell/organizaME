import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { originGuard } from './auth/csrf.ts'
import { requireSession } from './auth/session.ts'
import { fail, type AppDeps, type HonoEnv } from './http.ts'
import { authPrivateRoutes, authPublicRoutes } from './routes/auth.ts'
import { setupRoutes } from './routes/setup.ts'
import { tokenRoutes } from './routes/tokens.ts'
import { categoryRoutes, parserContextRoutes, paymentMethodRoutes, settingsRoutes } from './routes/catalog.ts'
import { botEntryRoutes, entryRoutes, installmentRoutes, transactionRoutes } from './routes/transactions.ts'
import { DomainError } from './services/errors.ts'
import { metricRoutes, monthRoutes, recurrenceRoutes, statementRoutes } from './routes/months.ts'
import { savingsRoutes } from './routes/savings.ts'
import { importRoutes } from './routes/imports.ts'
import { assistantRoutes } from './routes/assistant.ts'
import { cronRoutes, dataRoutes, exportRoutes, pushRoutes, storyRoutes } from './routes/extras.ts'
import { SECURITY_HEADERS } from './security.ts'

export type { AppDeps } from './http.ts'

export function createApp(deps: AppDeps): Hono<HonoEnv> {
  const app = new Hono<HonoEnv>().basePath('/api')

  app.use(async (c, next) => {
    c.set('deps', deps)
    await next()
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) c.res.headers.set(k, v)
    c.res.headers.set('Cache-Control', 'no-store')
  })
  app.use(originGuard)

  // Públicas
  app.get('/health', (c) => c.json({ ok: true }))
  app.route('/setup', setupRoutes)
  app.route('/auth', authPublicRoutes)

  // Com sessão
  app.route('/auth', authPrivateRoutes)
  app.get('/me', requireSession, (c) => c.json({ authenticated: true as const }))
  app.route('/tokens', tokenRoutes)
  app.route('/categories', categoryRoutes)
  app.route('/payment-methods', paymentMethodRoutes)
  app.route('/settings', settingsRoutes)
  app.route('/parser-context', parserContextRoutes)
  app.route('/entries', entryRoutes)
  app.route('/transactions', transactionRoutes)
  app.route('/installments', installmentRoutes)
  app.route('/imports', importRoutes)
  app.route('/recurrences', recurrenceRoutes)
  app.route('/months', monthRoutes)
  app.route('/statements', statementRoutes)
  app.route('/metrics', metricRoutes)
  app.route('/savings', savingsRoutes)
  app.route('/assistant', assistantRoutes)
  app.route('/stories', storyRoutes)
  app.route('/push', pushRoutes)
  app.route('/export.csv', exportRoutes)
  app.route('/data', dataRoutes)

  // Vercel Cron: Authorization: Bearer CRON_SECRET
  app.route('/cron', cronRoutes)

  // Bot: só Authorization: Bearer
  app.route('/v1/entries', botEntryRoutes)

  app.notFound((c) => fail(c, 404, 'not_found'))
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse()
    if (err instanceof DomainError) return fail(c, err.status, err.code)
    console.error('[api] erro não tratado', err)
    return fail(c, 500, 'internal_error')
  })

  return app
}
