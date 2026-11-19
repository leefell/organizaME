import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { createPgliteDb } from './pglite.ts'
import * as schema from './schema.ts'
import type { Db } from './types.ts'

// Migrar a cada teste custa caro; migra uma vez por worker e clona o diretório de dados.
let template: Promise<Blob> | null = null

function migratedTemplate(): Promise<Blob> {
  template ??= (async () => {
    const { client } = await createPgliteDb()
    const dump = await client.dumpDataDir('none')
    await client.close()
    return dump
  })()
  return template
}

/** Banco PGlite em memória, isolado, com todas as migrations aplicadas. */
export async function createTestDb(): Promise<Db> {
  const client = new PGlite({ loadDataDir: await migratedTemplate() })
  return drizzle({ client, schema }) as unknown as Db
}
