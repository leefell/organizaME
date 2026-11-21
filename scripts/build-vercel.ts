import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { build as esbuild } from 'esbuild'
import { build as viteBuild } from 'vite'
import { SECURITY_HEADERS } from '../server/security.ts'

// Monta .vercel/output (Build Output API v3): estáticos do Vite + uma função Node com a API
// inteira empacotada pelo esbuild (sem aliases nem imports .ts em runtime) + rotas e headers.
// Sem cron da Vercel (o plano Hobby só permite cron diário): o lembrete vem de .github/workflows/reminder.yml.
const OUT = '.vercel/output'
const FUNC = `${OUT}/functions/api.func`

rmSync(OUT, { recursive: true, force: true })

await viteBuild({ logLevel: 'warn' })
mkdirSync(`${OUT}/static`, { recursive: true })
cpSync('dist', `${OUT}/static`, { recursive: true })

mkdirSync(FUNC, { recursive: true })
await esbuild({
  entryPoints: ['server/vercel.ts'],
  outfile: `${FUNC}/index.mjs`,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  tsconfig: 'tsconfig.server.json',
  sourcemap: true,
  legalComments: 'none',
  // Pacotes CJS dentro de um bundle ESM ainda chamam require().
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'warning',
})
writeFileSync(
  `${FUNC}/.vc-config.json`,
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, shouldAddSourcemapSupport: true, maxDuration: 60 }, null, 2),
)

writeFileSync(
  `${OUT}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '^/assets/(.*)$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
        { src: '^/(.*)$', headers: SECURITY_HEADERS, continue: true },
        // Service worker e index.html sempre revalidados: senão o navegador segue numa versão antiga.
        { src: '^/(sw\\.js|registerSW\\.js|index\\.html|manifest\\.webmanifest)?$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
        { handle: 'filesystem' },
        { src: '^/api(?:/.*)?$', dest: '/api' },
        { src: '^/(.*)$', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
)

console.log(`[build-vercel] ${OUT} pronto`)
