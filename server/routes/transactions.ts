import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import { entryBodySchema, idParamSchema, installmentCreateSchema, installmentUpdateSchema, transactionCreateSchema, transactionUpdateSchema } from '../../shared/schemas.ts'
import { requireBearer } from '../auth/api-token.ts'
import { requireSession } from '../auth/session.ts'
import { categories, installmentPlans, paymentMethods, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { fail, validate, type Ctx, type HonoEnv } from '../http.ts'
import { createEntry, learnMemory } from '../services/entries.ts'
import { createInstallmentPlan, listInstallments, updateInstallmentPlan } from '../services/installments.ts'
import { isUuid, selectTransactions, toPaymentMethod, toTransaction } from '../services/mappers.ts'
import { initialStatus, statementMonthFor } from '../services/transactions.ts'

async function methodOf(db: Db, id: string | null) {
  if (!id) return null
  const [pm] = isUuid(id) ? await db.select().from(paymentMethods).where(eq(paymentMethods.id, id)) : []
  return pm ? toPaymentMethod(pm) : undefined
}

async function categoryExists(db: Db, id: string | null): Promise<boolean> {
  if (!id) return true
  const [cat] = isUuid(id) ? await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id)) : []
  return !!cat
}

async function getVisible(db: Db, id: string) {
  if (!isUuid(id)) return null
  const [row] = await selectTransactions(db).where(and(eq(transactions.id, id), eq(transactions.skipped, false)))
  return row ?? null
}

/** POST /entries e /v1/entries: 201 ao criar, 200 se o clientId já existia. */
async function postEntry(c: Ctx, body: { text: string; clientId: string; overrides?: object }) {
  const { db, now } = c.get('deps')
  const { created, ...result } = await createEntry(db, body, now())
  return c.json(result, created ? 201 : 200)
}

export const entryRoutes = new Hono<HonoEnv>().post('/', requireSession, validate('json', entryBodySchema), (c) => postEntry(c, c.req.valid('json')))

export const botEntryRoutes = new Hono<HonoEnv>().post('/', requireBearer, validate('json', entryBodySchema), (c) => postEntry(c, c.req.valid('json')))

export const transactionRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .post('/', validate('json', transactionCreateSchema), async (c) => {
    const { db, now } = c.get('deps')
    const body = c.req.valid('json')
    if (body.clientId) {
      const [dup] = await selectTransactions(db).where(eq(transactions.clientId, body.clientId))
      if (dup) return c.json(toTransaction(dup), 200)
    }
    const method = await methodOf(db, body.paymentMethodId)
    if (method === undefined) return fail(c, 422, 'unknown_payment_method')
    if (!(await categoryExists(db, body.categoryId))) return fail(c, 422, 'unknown_category')
    const today = todayIn(APP_TZ, now())
    const [row] = await db
      .insert(transactions)
      .values({
        ...body,
        clientId: body.clientId ?? null,
        status: body.status ?? initialStatus(body.date, today, method),
        statementMonth: statementMonthFor(body.date, body.kind, method),
      })
      .returning()
    if (body.categoryId) await learnMemory(db, body.title, body.categoryId)
    return c.json(toTransaction({ ...row!, installmentCount: null }), 201)
  })
  .patch('/:id', validate('param', idParamSchema), validate('json', transactionUpdateSchema), async (c) => {
    const { db } = c.get('deps')
    const current = await getVisible(db, c.req.valid('param').id)
    if (!current) return fail(c, 404, 'not_found')
    const body = c.req.valid('json')
    const merged = { ...current, ...body }
    const method = await methodOf(db, merged.paymentMethodId)
    if (method === undefined) return fail(c, 422, 'unknown_payment_method')
    if (body.categoryId !== undefined && !(await categoryExists(db, body.categoryId))) return fail(c, 422, 'unknown_category')
    const [row] = await db
      .update(transactions)
      .set({ ...body, statementMonth: statementMonthFor(merged.date, merged.kind, method) })
      .where(eq(transactions.id, current.id))
      .returning()
    if (body.categoryId && body.categoryId !== current.categoryId) await learnMemory(db, merged.title, body.categoryId)
    return c.json(toTransaction({ ...row!, installmentCount: current.installmentCount }))
  })
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    const { db } = c.get('deps')
    const current = await getVisible(db, c.req.valid('param').id)
    if (!current) return fail(c, 404, 'not_found')
    // Ocorrência de recorrência vira `skipped` (fica só no banco para não ser recriada).
    if (current.recurrenceId) await db.update(transactions).set({ skipped: true }).where(eq(transactions.id, current.id))
    else await db.delete(transactions).where(eq(transactions.id, current.id))
    return c.body(null, 204)
  })

export const installmentRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json(await listInstallments(c.get('deps').db)))
  .post('/', validate('json', installmentCreateSchema), async (c) => {
    const { db, now } = c.get('deps')
    return c.json(await createInstallmentPlan(db, c.req.valid('json'), now()), 201)
  })
  .patch('/:id', validate('param', idParamSchema), validate('json', installmentUpdateSchema), async (c) =>
    c.json(await updateInstallmentPlan(c.get('deps').db, c.req.valid('param').id, c.req.valid('json'))),
  )
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    const [row] = await c.get('deps').db.delete(installmentPlans).where(eq(installmentPlans.id, id)).returning()
    return row ? c.body(null, 204) : fail(c, 404, 'not_found')
  })
