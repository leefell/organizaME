import { and, eq, lte, or, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  checkPaymentMethodDays,
  idParamSchema,
  paymentMethodCreateSchema,
  paymentMethodUpdateSchema,
  settingsUpdateSchema,
} from '../../shared/schemas.ts'
import { requireSession } from '../auth/session.ts'
import { categories, installmentPlans, paymentMethods, recurrences, settings, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { fail, validate, type HonoEnv } from '../http.ts'
import { loadParserContext } from '../services/context.ts'
import { getSettingsRow, isUuid, toCategory, toPaymentMethod, toSettings } from '../services/mappers.ts'
import { statementMonthFor } from '../services/transactions.ts'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import type { PaymentMethod } from '../../shared/types.ts'

async function inUse(db: Db, column: 'categoryId' | 'paymentMethodId', id: string): Promise<boolean> {
  const [t] = await db.select({ n: sql<number>`1` }).from(transactions).where(eq(transactions[column], id)).limit(1)
  if (t) return true
  const [r] = await db.select({ n: sql<number>`1` }).from(recurrences).where(eq(recurrences[column], id)).limit(1)
  if (r) return true
  const [p] = await db.select({ n: sql<number>`1` }).from(installmentPlans).where(eq(installmentPlans[column], id)).limit(1)
  return !!p
}

/**
 * Fechamento, vencimento ou tipo do cartão mudou: recalcula a fatura das compras ainda não pagas.
 * Se deixou de ser crédito, zera statement_month de todas e marca como pagas as que já passaram.
 */
async function recalcStatements(db: Db, method: PaymentMethod, today: string): Promise<void> {
  const own = and(eq(transactions.paymentMethodId, method.id), eq(transactions.skipped, false))
  if (method.kind !== 'credit') {
    await db.update(transactions).set({ statementMonth: null }).where(own)
    await db.update(transactions).set({ status: 'paid' }).where(and(own, eq(transactions.status, 'pending'), lte(transactions.date, today)))
    return
  }
  const pending = await db.select().from(transactions).where(and(own, eq(transactions.status, 'pending')))
  for (const t of pending) {
    const statementMonth = statementMonthFor(t.date, t.kind, method)
    if (statementMonth !== t.statementMonth) await db.update(transactions).set({ statementMonth }).where(eq(transactions.id, t.id))
  }
}

const archivedAt = (archived: boolean | undefined, now: Date) => (archived === undefined ? {} : { archivedAt: archived ? now : null })

export const categoryRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const rows = await c.get('deps').db.select().from(categories).orderBy(categories.createdAt)
    return c.json(rows.map(toCategory))
  })
  .post('/', validate('json', categoryCreateSchema), async (c) => {
    const [row] = await c.get('deps').db.insert(categories).values(c.req.valid('json')).returning()
    return c.json(toCategory(row!), 201)
  })
  .patch('/:id', validate('param', idParamSchema), validate('json', categoryUpdateSchema), async (c) => {
    const { db, now } = c.get('deps')
    const { id } = c.req.valid('param')
    const { archived, ...rest } = c.req.valid('json')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    const [row] = await db.update(categories).set({ ...rest, ...archivedAt(archived, now()) }).where(eq(categories.id, id)).returning()
    return row ? c.json(toCategory(row)) : fail(c, 404, 'not_found')
  })
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    if (await inUse(db, 'categoryId', id)) {
      const [row] = await db.update(categories).set({ archivedAt: now() }).where(eq(categories.id, id)).returning()
      return row ? c.json({ archived: true }) : fail(c, 404, 'not_found')
    }
    const [row] = await db.delete(categories).where(eq(categories.id, id)).returning()
    return row ? c.json({ archived: false }) : fail(c, 404, 'not_found')
  })

export const paymentMethodRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const rows = await c.get('deps').db.select().from(paymentMethods).orderBy(paymentMethods.createdAt)
    return c.json(rows.map(toPaymentMethod))
  })
  .post('/', validate('json', paymentMethodCreateSchema), async (c) => {
    const [row] = await c.get('deps').db.insert(paymentMethods).values(c.req.valid('json')).returning()
    return c.json(toPaymentMethod(row!), 201)
  })
  .patch('/:id', validate('param', idParamSchema), validate('json', paymentMethodUpdateSchema), async (c) => {
    const { db, now } = c.get('deps')
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    const { archived, ...rest } = c.req.valid('json')
    const [current] = await db.select().from(paymentMethods).where(eq(paymentMethods.id, id))
    if (!current) return fail(c, 404, 'not_found')
    // A regra do crédito vale sobre o registro mesclado.
    const merged = { ...current, ...rest }
    const check = z.object({}).superRefine((_, ctx) => checkPaymentMethodDays(merged, ctx)).safeParse({})
    if (!check.success) return fail(c, 400, 'invalid_body', check.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })))
    const billingChanged = merged.kind !== current.kind || merged.closingDay !== current.closingDay || merged.dueDay !== current.dueDay
    const row = await db.transaction(async (tx) => {
      const [updated] = await tx.update(paymentMethods).set({ ...rest, ...archivedAt(archived, now()) }).where(eq(paymentMethods.id, id)).returning()
      if (billingChanged) await recalcStatements(tx as unknown as Db, toPaymentMethod(updated!), todayIn(APP_TZ, now()))
      return updated!
    })
    return c.json(toPaymentMethod(row))
  })
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    const { id } = c.req.valid('param')
    if (!isUuid(id)) return fail(c, 404, 'not_found')
    if (await inUse(db, 'paymentMethodId', id)) {
      const [row] = await db.update(paymentMethods).set({ archivedAt: now() }).where(eq(paymentMethods.id, id)).returning()
      return row ? c.json({ archived: true }) : fail(c, 404, 'not_found')
    }
    const [row] = await db.delete(paymentMethods).where(eq(paymentMethods.id, id)).returning()
    return row ? c.json({ archived: false }) : fail(c, 404, 'not_found')
  })

export const settingsRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json(toSettings(await getSettingsRow(c.get('deps').db))))
  .patch('/', validate('json', settingsUpdateSchema), async (c) => {
    const { db } = c.get('deps')
    const body = c.req.valid('json')
    await getSettingsRow(db)
    for (const [field, mustBeCredit] of [['defaultPaymentMethodId', false], ['defaultCreditCardId', true]] as const) {
      const id = body[field]
      if (!id) continue
      const [pm] = isUuid(id) ? await db.select().from(paymentMethods).where(or(eq(paymentMethods.id, id))) : []
      if (!pm || pm.archivedAt) return fail(c, 422, 'unknown_payment_method')
      if (mustBeCredit && pm.kind !== 'credit') return fail(c, 422, 'not_a_credit_card')
    }
    const [row] = await db.update(settings).set(body).where(eq(settings.id, 1)).returning()
    return c.json(toSettings(row!))
  })

export const parserContextRoutes = new Hono<HonoEnv>().use(requireSession).get('/', async (c) => c.json(await loadParserContext(c.get('deps').db)))
