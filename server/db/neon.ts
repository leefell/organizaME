import { Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import * as schema from './schema.ts'
import type { Db } from './types.ts'

/**
 * Neon via WebSocket (Pool): permite transações reais. Node 22+ já tem `WebSocket` global.
 * O Pool conecta sob demanda, então criar o cliente não abre conexão.
 */
export function createNeonDb(url: string): { db: Db; close: () => Promise<void> } {
  const pool = new Pool({ connectionString: url })
  pool.on('error', (err: Error) => console.error('[db] erro no pool do Neon', err))
  const db = drizzle({ client: pool, schema }) as unknown as Db
  return { db, close: () => pool.end() }
}
