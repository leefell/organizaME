import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import { entryBodySchema, idParamSchema, installmentCreateSchema, installmentUpdateSchema, transactionCreateSchema, transactionUpdateSchema } from '../../shared/schemas.ts'
import { requireBearer } from '../auth/api-token.ts'
import { requireSession } from '../auth/session.ts'
import { installmentPlans, transactions } from '../db/schema.ts'
import { fail, validate, type Ctx, type HonoEnv } from '../http.ts'
import { createEntry } from '../services/entries.ts'
import { createInstallmentPlan, listInstallments, updateInstallmentPlan } from '../services/installments.ts'
import { isUuid, selectTransactions, toTransaction } from '../services/mappers.ts'
import { createTransaction, deleteTransaction, updateTransaction } from '../services/transactions.ts'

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
    return c.json(await createTransaction(db, body, todayIn(APP_TZ, now())), 201)
  })
  .patch('/:id', validate('param', idParamSchema), validate('json', transactionUpdateSchema), async (c) =>
    c.json(await updateTransaction(c.get('deps').db, c.req.valid('param').id, c.req.valid('json'))),
  )
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    await deleteTransaction(c.get('deps').db, c.req.valid('param').id)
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
