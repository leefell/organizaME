import { describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { createTestDb } from './test-db.ts'
import { categories, settings } from './schema.ts'

const rows = (r: unknown) => (r as { rows: unknown[] }).rows

describe('createTestDb', () => {
  it('aplica as migrations e responde select 1', async () => {
    const db = await createTestDb()
    const r = await db.execute(sql`select 1 as one`)
    expect(rows(r)[0]).toEqual({ one: 1 })
  })

  it('cada banco é isolado', async () => {
    const a = await createTestDb()
    const b = await createTestDb()
    await a.insert(categories).values({ name: 'Mercado', color: '#E4572E' })
    expect(await a.select().from(categories)).toHaveLength(1)
    expect(await b.select().from(categories)).toHaveLength(0)
  })

  it('checks do schema: valor > 0, data como string, settings em linha única', async () => {
    const db = await createTestDb()
    await expect(db.execute(sql`insert into transactions (title, amount_cents, kind, date, status) values ('x', 0, 'expense', '2026-11-19', 'paid')`)).rejects.toThrow()
    await db.execute(sql`insert into transactions (title, amount_cents, kind, date, status) values ('x', 3200, 'expense', '2026-11-19', 'paid')`)
    const r = await db.execute(sql`select date from transactions`)
    expect(rows(r)[0]).toEqual({ date: '2026-11-19' })
    await db.insert(settings).values({})
    await expect(db.insert(settings).values({ id: 2 })).rejects.toThrow()
  })
})
