import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { build as viteBuild } from 'vite'
import { SECURITY_HEADERS } from '../server/security.ts'

// Demonstração pública: só o front, com o adaptador em memória (modo `demo`), sem API, banco nem
// segredos. Monta .vercel/output (Build Output API v3) com os mesmos headers de segurança do app.
const OUT = '.vercel/output'

rmSync(OUT, { recursive: true, force: true })

await viteBuild({ mode: 'demo', logLevel: 'warn' })
mkdirSync(`${OUT}/static`, { recursive: true })
cpSync('dist', `${OUT}/static`, { recursive: true })

writeFileSync(
  `${OUT}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '^/assets/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
        { src: '^/(.*)$', headers: { ...SECURITY_HEADERS, 'X-Robots-Tag': 'noindex' }, continue: true },
        { src: '^/(sw\\.js|registerSW\\.js|index\\.html|manifest\\.webmanifest)?$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
        { handle: 'filesystem' },
        { src: '^/(.*)$', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
)

console.log(`[build-demo] ${OUT} pronto (demonstração, sem API)`)
