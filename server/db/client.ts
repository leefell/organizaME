import type { Db } from './types.ts'

export type { Db } from './types.ts'

export const LOCAL_PGLITE_DIR = process.env.PGLITE_DIR?.trim() || '.data/pglite'

/**
 * Neon se houver `url` (DATABASE_URL); senão PGlite persistido em `.data/pglite`, com migrations
 * aplicadas. Importa cada driver sob demanda para o bundle de produção não carregar o PGlite.
 */
export async function createDb(url?: string): Promise<{ db: Db; close: () => Promise<void> }> {
  if (url) {
    const { createNeonDb } = await import('./neon.ts')
    return createNeonDb(url)
  }
  const { createPgliteDb } = await import('./pglite.ts')
  return createPgliteDb(LOCAL_PGLITE_DIR)
}
