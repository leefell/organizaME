import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import type * as schema from './schema.ts'

export type Schema = typeof schema
/** Banco usado pelo app: Neon (produção) ou PGlite (testes e dev local), com a mesma API do Drizzle. */
export type Db = PgDatabase<PgQueryResultHKT, Schema>

export const MIGRATIONS_FOLDER = 'server/drizzle'
