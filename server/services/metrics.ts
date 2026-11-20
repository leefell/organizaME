import { and, eq, isNotNull } from 'drizzle-orm'
import { addMonthsToKey, APP_TZ, todayIn } from '../../shared/dates.ts'
import { computeMetrics } from '../../shared/metrics.ts'
import type { Metrics, MonthKey } from '../../shared/types.ts'
import { paymentMethods, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { selectTransactions, toPaymentMethod, toTransaction } from './mappers.ts'
import { getMonthView } from './month-view.ts'

const HISTORY_MONTHS = 6

/** GET /metrics: junta os dados do banco e chama o cálculo puro de shared/metrics.ts. */
export async function getMetrics(db: Db, month: MonthKey, now: Date): Promise<Metrics> {
  const today = todayIn(APP_TZ, now)
  const months = Array.from({ length: HISTORY_MONTHS }, (_, i) => addMonthsToKey(month, i - (HISTORY_MONTHS - 1)))
  // Sequencial: getMonthView materializa recorrências e não deve correr em paralelo sobre os mesmos meses.
  const views = []
  for (const m of months) views.push(await getMonthView(db, m, today, now))
  const view = views.at(-1)!
  const prevView = views.at(-2)!

  const [cards, pending] = await Promise.all([
    db.select().from(paymentMethods).where(eq(paymentMethods.kind, 'credit')),
    selectTransactions(db).where(and(eq(transactions.status, 'pending'), eq(transactions.skipped, false), isNotNull(transactions.statementMonth))),
  ])

  return computeMetrics({
    month,
    today,
    view,
    prevView,
    history: views.map((v) => ({ month: v.month, totals: v.totals })),
    cards: cards.map(toPaymentMethod),
    creditPending: pending.map(toTransaction),
  })
}
