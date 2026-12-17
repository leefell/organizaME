import { execSync } from 'node:child_process'

// Build da Vercel. Com DEMO=1 (projeto da demonstração pública) monta só o front em modo demo,
// sem migrations nem banco. Sem DEMO, é o app de verdade: migrations e depois o build completo.
const run = (cmd: string) => execSync(cmd, { stdio: 'inherit' })

if (process.env.DEMO === '1') {
  run('tsx scripts/build-demo.ts')
} else {
  run('tsx scripts/migrate.ts')
  run('tsx scripts/build-vercel.ts')
}
