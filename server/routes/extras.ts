import { and, asc, eq, gte, isNull, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import { pushSubscriptionBodySchema, pushUnsubscribeBodySchema, storyKeyParamSchema } from '../../shared/schemas.ts'
import { safeEqual } from '../auth/crypto.ts'
import { requireSession } from '../auth/session.ts'
import { categories, paymentMethods, pushSubscriptions, reminderLog, storyViews, transactions } from '../db/schema.ts'
import { fail, validate, type HonoEnv } from '../http.ts'
import { getSettingsRow } from '../services/mappers.ts'
import { getStories } from '../services/stories.ts'
import { wipeAllData } from '../services/wipe.ts'

export const storyRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .get('/', async (c) => {
    const { db, now } = c.get('deps')
    return c.json(await getStories(db, now()))
  })
  .post('/:key/seen', validate('param', storyKeyParamSchema), async (c) => {
    const { db, now } = c.get('deps')
    await db.insert(storyViews).values({ storyKey: c.req.valid('param').key, seenAt: now() }).onConflictDoNothing()
    return c.body(null, 204)
  })

export const pushRoutes = new Hono<HonoEnv>()
  .use(requireSession)
  .post('/subscription', validate('json', pushSubscriptionBodySchema), async (c) => {
    const { endpoint, keys } = c.req.valid('json')
    await c
      .get('deps')
      .db.insert(pushSubscriptions)
      .values({ endpoint, p256dh: keys.p256dh, auth: keys.auth })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh: keys.p256dh, auth: keys.auth } })
    return c.body(null, 204)
  })
  .delete('/subscription', validate('json', pushUnsubscribeBodySchema), async (c) => {
    await c.get('deps').db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, c.req.valid('json').endpoint))
    return c.body(null, 204)
  })

export const REMINDER = { title: 'organizaME', body: 'Lançou o almoço de hoje?', url: '/?lancar=1' }

/** Vercel Cron, a cada hora: envia o lembrete no horário escolhido se ainda não houve lançamento hoje. */
export const cronRoutes = new Hono<HonoEnv>().get('/reminder', async (c) => {
  const { db, now, env, sendPush } = c.get('deps')
  const auth = c.req.header('authorization') ?? ''
  if (!env.CRON_SECRET || !safeEqual(auth, `Bearer ${env.CRON_SECRET}`)) return fail(c, 401, 'unauthorized')

  const t = now()
  const today = todayIn(APP_TZ, t)
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: APP_TZ, hour: '2-digit', hourCycle: 'h23' }).format(t)
  const s = await getSettingsRow(db)
  if (!s.reminderEnabled || s.reminderTime.slice(0, 2) !== hour) return c.json({ sent: 0, reason: 'not_now' })

  const [already] = await db.select().from(reminderLog).where(eq(reminderLog.day, today))
  if (already) return c.json({ sent: 0, reason: 'already_sent' })
  const [launched] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(isNull(transactions.recurrenceId), gte(sql`(${transactions.createdAt} at time zone ${APP_TZ})::date`, sql`${today}::date`)))
    .limit(1)
  if (launched) return c.json({ sent: 0, reason: 'already_launched' })

  const subs = await db.select().from(pushSubscriptions)
  let sent = 0
  for (const sub of subs) {
    const r = await sendPush({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, REMINDER)
    if (r.gone) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id))
    if (r.ok) sent++
  }
  await db.insert(reminderLog).values({ day: today, sentAt: t }).onConflictDoNothing()
  return c.json({ sent })
})

/** Célula CSV: aspas quando preciso e aspa simples antes de = + - @ (evita fórmula no Excel). */
function cell(v: string): string {
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

const BOM = String.fromCharCode(0xfeff)

const reais = (cents: number) => `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`

export const exportRoutes = new Hono<HonoEnv>().use(requireSession).get('/', async (c) => {
  const { db } = c.get('deps')
  const rows = await db
    .select({
      date: transactions.date,
      title: transactions.title,
      amountCents: transactions.amountCents,
      kind: transactions.kind,
      status: transactions.status,
      category: categories.name,
      method: paymentMethods.name,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(paymentMethods, eq(transactions.paymentMethodId, paymentMethods.id))
    .where(eq(transactions.skipped, false))
    .orderBy(asc(transactions.date), asc(transactions.createdAt))
  const lines = [
    'data,titulo,valor,tipo,categoria,forma,status',
    ...rows.map((r) =>
      [r.date, r.title, reais(r.amountCents), r.kind === 'income' ? 'receita' : 'despesa', r.category ?? '', r.method ?? '', r.status === 'paid' ? 'pago' : 'pendente']
        .map(cell)
        .join(','),
    ),
  ]
  // BOM para o Excel abrir em UTF-8.
  return c.body(`${BOM}${lines.join('\r\n')}\r\n`, 200, {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': 'attachment; filename="organizame.csv"',
  })
})

/** Apagar tudo (Ajustes): some com todos os dados, menos o login. */
export const dataRoutes = new Hono<HonoEnv>().use(requireSession).delete('/', async (c) => {
  await wipeAllData(c.get('deps').db)
  return c.body(null, 204)
})
