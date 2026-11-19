import { defineConfig } from 'drizzle-kit'

// Só para `npm run db:generate` (gera SQL a partir do schema; não precisa de banco).
// As migrations são aplicadas por scripts/migrate.ts (Neon com DATABASE_URL, senão PGlite local).
export default defineConfig({
  dialect: 'postgresql',
  schema: './server/db/schema.ts',
  out: './server/drizzle',
  casing: 'snake_case',
})
