import { getRequestListener } from '@hono/node-server'
import { createApp } from './app.ts'
import { createNeonDb } from './db/neon.ts'
import { readEnv } from './env.ts'
import { createWebPush } from './push.ts'

// Entrada da função Vercel. scripts/build-vercel.ts empacota este arquivo com esbuild em
// .vercel/output/functions/api.func/index.mjs (resolve os aliases e as extensões .ts).
const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL não definida')

const { db } = createNeonDb(url)
const env = readEnv(process.env, { requireProd: true })
const app = createApp({ db, now: () => new Date(), env, sendPush: createWebPush(env) })

export default getRequestListener(app.fetch)
