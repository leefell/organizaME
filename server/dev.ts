import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { createDb, LOCAL_PGLITE_DIR } from './db/client.ts'
import { readEnv } from './env.ts'

// API local: Neon se houver DATABASE_URL no .env, senão PGlite em .data/pglite (migrations aplicadas).
try {
  process.loadEnvFile()
} catch {
  // sem .env: segue com os padrões de dev
}

const url = process.env.DATABASE_URL?.trim() || undefined
const { db } = await createDb(url)
const app = createApp({
  db,
  now: () => new Date(),
  env: readEnv(process.env),
  sendPush: async (target, payload) => {
    console.log('[push dev] não enviado:', payload.body, '→', target.endpoint.slice(0, 40))
    return { ok: true }
  },
})
const port = Number(process.env.PORT ?? 8787)

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API em http://localhost:${info.port}/api (${url ? 'Neon' : `PGlite em ${LOCAL_PGLITE_DIR}`})`)
})
