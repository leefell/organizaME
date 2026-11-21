import { mkdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from './schema.ts'
import { MIGRATIONS_FOLDER, type Db } from './types.ts'

/** PGlite (Postgres em WASM): em memória sem `dataDir`, ou persistido em disco (dev local). */
export async function createPgliteDb(dataDir?: string, opts: { migrate?: boolean } = {}): Promise<{ db: Db; client: PGlite; close: () => Promise<void> }> {
  if (dataDir) mkdirSync(dataDir, { recursive: true })
  const client = dataDir ? new PGlite(dataDir) : new PGlite()
  const db = drizzle({ client, schema }) as unknown as Db
  if (opts.migrate ?? true) await migrate(drizzle({ client }), { migrationsFolder: MIGRATIONS_FOLDER })
  return { db, client, close: () => client.close() }
}
