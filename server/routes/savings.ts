import { eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import { computeSavingsOverview } from '../../shared/savings.ts'
import { idParamSchema, savingsBalanceBodySchema, savingsBoxCreateSchema, savingsBoxUpdateSchema } from '../../shared/schemas.ts'
import type { SavingsBox } from '../../shared/types.ts'
import { requireSession } from '../auth/session.ts'
import { savingsBoxes, savingsSnapshots } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { fail, validate, type HonoEnv } from '../http.ts'
import { isUuid } from '../services/mappers.ts'

async function overview(db: Db) {
  const [boxes, snapshots] = await Promise.all([db.select().from(savingsBoxes), db.select().from(savingsSnapshots)])
  return computeSavingsOverview(
    boxes.map((b) => ({ ...b, archivedAt: b.archivedAt ? b.archivedAt.toISOString() : null })),
    snapshots,
  )
}

async function boxById(db: Db, id: string): Promise<SavingsBox | undefined> {
  return (await overview(db)).boxes.find((b) => b.id === id)
}

/** Caixinhas: saldo manual, fora do fluxo do mês. */
export const savingsRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json(await overview(c.get('deps').db)))
  .post('/boxes', validate('json', savingsBoxCreateSchema), async (c) => {
    const { db } = c.get('deps')
    const [{ next }] = (await db.select({ next: sql<number>`coalesce(max(${savingsBoxes.sort}), -1) + 1` }).from(savingsBoxes)) as [{ next: number }]
    const [row] = await db.insert(savingsBoxes).values({ ...c.req.valid('json'), sort: Number(next) }).returning()
    return c.json(await boxById(db, row!.id), 201)
  })
  .patch('/boxes/:id', validate('param', idParamSchema), validate('json', savingsBoxUpdateSchema), async (c) => {
    const { db, now } = c.get('deps')
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    const { archived, ...rest } = c.req.valid('json')
    const [row] = await db
      .update(savingsBoxes)
      .set({ ...rest, ...(archived === undefined ? {} : { archivedAt: archived ? now() : null }) })
      .where(eq(savingsBoxes.id, id))
      .returning()
    return row ? c.json(await boxById(db, id)) : fail(c, 404, 'not_found')
  })
  .delete('/boxes/:id', validate('param', idParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    const [row] = await db.update(savingsBoxes).set({ archivedAt: now() }).where(eq(savingsBoxes.id, id)).returning()
    return row ? c.body(null, 204) : fail(c, 404, 'not_found')
  })
  .post('/boxes/:id/balance', validate('param', idParamSchema), validate('json', savingsBalanceBodySchema), async (c) => {
    const { db, now } = c.get('deps')
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    const [box] = await db.select({ id: savingsBoxes.id }).from(savingsBoxes).where(eq(savingsBoxes.id, id))
    if (!box) return fail(c, 404, 'not_found')
    const { balanceCents, recordedOn } = c.req.valid('json')
    await db
      .insert(savingsSnapshots)
      .values({ boxId: id, balanceCents, recordedOn: recordedOn ?? todayIn(APP_TZ, now()) })
      .onConflictDoUpdate({ target: [savingsSnapshots.boxId, savingsSnapshots.recordedOn], set: { balanceCents } })
    return c.json(await boxById(db, id))
  })
