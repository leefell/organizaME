import { and, eq, gte, isNull, sql } from 'drizzle-orm'
import { addDays, addMonthsToKey, APP_TZ, monthKeyOf, todayIn } from '../../shared/dates.ts'
import { buildStories } from '../../shared/stories.ts'
import type { Story } from '../../shared/types.ts'
import { categories, paymentMethods, storyViews, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { selectTransactions, toCategory, toPaymentMethod, toTransaction } from './mappers.ts'
import { getMonthView, statementsFor } from './month-view.ts'

/** Dias seguidos (até hoje, ou até ontem se hoje ainda não teve) com pelo menos um lançamento do usuário. */
export async function streakDays(db: Db, today: string): Promise<number> {
  const since = addDays(today, -400)
  const rows = await db
    .selectDistinct({ day: sql<string>`to_char(${transactions.createdAt} at time zone ${APP_TZ}, 'YYYY-MM-DD')` })
    .from(transactions)
    .where(and(isNull(transactions.recurrenceId), gte(transactions.createdAt, new Date(`${since}T00:00:00Z`))))
  const days = new Set(rows.map((r) => r.day))
  let cursor = days.has(today) ? today : addDays(today, -1)
  let n = 0
  while (days.has(cursor)) {
    n++
    cursor = addDays(cursor, -1)
  }
  return n
}

/** Histórias do dia a partir dos dados reais, com `seen` vindo de story_views. */
export async function getStories(db: Db, now: Date): Promise<Story[]> {
  const today = todayIn(APP_TZ, now)
  const month = monthKeyOf(today)
  const tomorrow = addDays(today, 1)
  const yesterday = addDays(today, -1)
  const nextMonth = addMonthsToKey(month, 1)

  const view = await getMonthView(db, month, today, now)
  const prevMonthView = await getMonthView(db, addMonthsToKey(month, -1), today, now)
  const [cats, pms, yRows, views, nextStatements, tomorrowRows, streak] = await Promise.all([
    db.select().from(categories),
    db.select().from(paymentMethods),
    selectTransactions(db).where(and(eq(transactions.date, yesterday), eq(transactions.skipped, false))),
    db.select().from(storyViews),
    statementsFor(db, nextMonth, today),
    // Último dia do mês: os lançamentos de amanhã (mês seguinte) entram para a história "due".
    monthKeyOf(tomorrow) !== month ? selectTransactions(db).where(and(eq(transactions.date, tomorrow), eq(transactions.skipped, false))) : Promise.resolve([]),
    streakDays(db, today),
  ])

  const statements = [...view.statements, ...nextStatements.filter((s) => s.status === 'open')]
  return buildStories({
    today,
    view: { ...view, transactions: [...view.transactions, ...tomorrowRows.map(toTransaction)], statements },
    prevMonthView,
    yesterdayTxs: yRows.map(toTransaction),
    categories: cats.map(toCategory),
    paymentMethods: pms.map(toPaymentMethod),
    streakDays: streak,
    seenKeys: new Set(views.map((v) => v.storyKey)),
  })
}
