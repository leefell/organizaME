import { LOCAL_PGLITE_DIR } from '../server/db/client.ts'
import { MIGRATIONS_FOLDER } from '../server/db/types.ts'

// Aplica as migrations de server/drizzle. Com DATABASE_URL: Neon (produção ou branch do preview).
// Sem DATABASE_URL: PGlite local em .data/pglite. Na Vercel, DATABASE_URL é obrigatória.
try {
  process.loadEnvFile()
} catch {
  // sem .env
}

const url = process.env.DATABASE_URL?.trim()

if (url) {
  const { Pool } = await import('@neondatabase/serverless')
  const { drizzle } = await import('drizzle-orm/neon-serverless')
  const { migrate } = await import('drizzle-orm/neon-serverless/migrator')
  const pool = new Pool({ connectionString: url })
  await migrate(drizzle({ client: pool }), { migrationsFolder: MIGRATIONS_FOLDER })
  await pool.end()
  console.log('[migrate] Neon atualizado')
} else {
  if (process.env.VERCEL) throw new Error('[migrate] DATABASE_URL é obrigatória na Vercel')
  const { createPgliteDb } = await import('../server/db/pglite.ts')
  const { close } = await createPgliteDb(LOCAL_PGLITE_DIR)
  await close()
  console.log(`[migrate] PGlite atualizado em ${LOCAL_PGLITE_DIR}`)
}
