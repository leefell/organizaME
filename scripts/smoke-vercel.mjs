// Sobe a função empacotada (.vercel/output/functions/api.func/index.mjs) em Node puro, sem tsx,
// e chama GET /api/health. Prova que o bundle não depende de aliases nem de arquivos .ts.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

process.env.DATABASE_URL ??= 'postgres://smoke:smoke@localhost:5432/smoke' // o Pool só conecta na 1ª query
process.env.RP_ID ??= 'localhost'
process.env.ORIGIN ??= 'http://localhost'

const mod = await import(pathToFileURL(resolve('.vercel/output/functions/api.func/index.mjs')).href)
const server = createServer(mod.default).listen(0)
const { port } = server.address()
try {
  const res = await fetch(`http://localhost:${port}/api/health`)
  const body = await res.text()
  console.log('[smoke] GET /api/health →', res.status, body)
  if (res.status !== 200) process.exitCode = 1
} finally {
  server.close()
}
