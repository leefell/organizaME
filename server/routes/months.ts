import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import { idParamSchema, monthParamSchema, recurrenceCreateSchema, recurrenceUpdateSchema, statementPayParamSchema } from '../../shared/schemas.ts'
import { requireSession } from '../auth/session.ts'
import { recurrences, transactions } from '../db/schema.ts'
import { fail, validate, type HonoEnv } from '../http.ts'
import { isUuid, toRecurrence } from '../services/mappers.ts'
import { getMonthView, statementsFor } from '../services/month-view.ts'

export const recurrenceRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const rows = await c.get('deps').db.select().from(recurrences).orderBy(recurrences.createdAt)
    return c.json(rows.map(toRecurrence))
  })
  .post('/', validate('json', recurrenceCreateSchema), async (c) => {
    const [row] = await c.get('deps').db.insert(recurrences).values(c.req.valid('json')).returning()
    return c.json(toRecurrence(row!), 201)
  })
  .patch('/:id', validate('param', idParamSchema), validate('json', recurrenceUpdateSchema), async (c) => {
    const { db } = c.get('deps')
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    const [current] = await db.select().from(recurrences).where(eq(recurrences.id, id))
    if (!current) return fail(c, 404, 'not_found')
    const body = c.req.valid('json')
    const merged = { ...current, ...body }
    if (merged.endsOn && merged.endsOn < merged.startsOn) return fail(c, 400, 'invalid_body', [{ path: 'endsOn', message: 'O fim não pode ser antes do início' }])
    const [row] = await db.update(recurrences).set(body).where(eq(recurrences.id, id)).returning()
    return c.json(toRecurrence(row!))
  })
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    // Ocorrências já gravadas ficam como lançamentos comuns (FK set null); a projeção some.
    const [row] = await c.get('deps').db.delete(recurrences).where(eq(recurrences.id, id)).returning()
    return row ? c.body(null, 204) : fail(c, 404, 'not_found')
  })

export const monthRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/:month', validate('param', monthParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    const t = now()
    return c.json(await getMonthView(db, c.req.valid('param').month, todayIn(APP_TZ, t), t))
  })

export const statementRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .post('/:paymentMethodId/:month/pay', validate('param', statementPayParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    const { paymentMethodId, month } = c.req.valid('param')
    if (!isUuid(paymentMethodId)) return fail(c, 404, 'not_found')
    const paid = await db
      .update(transactions)
      .set({ status: 'paid' })
      .where(and(eq(transactions.paymentMethodId, paymentMethodId), eq(transactions.statementMonth, month), eq(transactions.skipped, false)))
      .returning({ id: transactions.id })
    if (paid.length === 0) return fail(c, 404, 'not_found')
    const statement = (await statementsFor(db, month, todayIn(APP_TZ, now()))).find((s) => s.paymentMethodId === paymentMethodId)
    return c.json(statement)
  })
