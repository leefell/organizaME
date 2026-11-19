import type { Hono } from 'hono'
import { createApp } from './app.ts'
import { createTestDb } from './db/test-db.ts'
import { readEnv, type AppEnv } from './env.ts'
import type { AppDeps, HonoEnv } from './http.ts'
import type { Db } from './db/types.ts'

/** "Agora" padrão dos testes: 2026-11-19 12:00 em São Paulo. */
export const TEST_NOW = new Date('2026-11-19T15:00:00Z')

export interface TestApp {
  app: Hono<HonoEnv>
  db: Db
  deps: AppDeps
}

/** App sobre um banco PGlite novo. `over` troca dependências (relógio, env...). */
export async function testApp(over: { db?: Db; now?: () => Date; env?: Partial<AppEnv> } = {}): Promise<TestApp> {
  const db = over.db ?? (await createTestDb())
  const deps: AppDeps = {
    db,
    now: over.now ?? (() => TEST_NOW),
    env: { ...readEnv({}), SETUP_TOKEN: 'setup-token-de-teste', CRON_SECRET: 'cron-secret-de-teste', ...over.env },
  }
  return { app: createApp(deps), db, deps }
}
