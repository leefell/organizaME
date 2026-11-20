import { daysInMonth, monthKeyOf, parseISODate, toISODate } from './dates.ts'
import type { Cents, ISODate, Metrics, MonthKey, MonthTotals, MonthView, PaymentMethod, Transaction } from './types.ts'

export interface MetricsInput {
  month: MonthKey
  today: ISODate
  view: MonthView
  prevView: MonthView
  /** Totais dos meses do histórico (até 6, terminando no mês pedido), em ordem. */
  history: { month: MonthKey; totals: MonthTotals }[]
  /** Cartões de crédito. */
  cards: PaymentMethod[]
  /** Compras pendentes no crédito (com statementMonth), de qualquer mês. */
  creditPending: Transaction[]
}

/** Despesas por dia do mês (competência, sem saldo de fatura), índice 0 = dia 1. */
function dailyExpenses(month: MonthKey, txs: Transaction[]): Cents[] {
  const { year, month: m } = parseISODate(`${month}-01`)
  const days = new Array<number>(daysInMonth(year, m)).fill(0)
  for (const t of txs) {
    if (t.kind !== 'expense' || t.carryover || monthKeyOf(t.date) !== month) continue
    days[parseISODate(t.date).day - 1]! += t.amountCents
  }
  return days
}

function cumulative(values: number[]): number[] {
  let sum = 0
  return values.map((v) => (sum += v))
}

/**
 * Métricas do mês (pura): ritmo acumulado contra o mês anterior até o mesmo dia (clampado),
 * gasto por dia, histórico, categorias e situação de cada cartão.
 */
export function computeMetrics(input: MetricsInput): Metrics {
  const { month, today, view, prevView } = input
  const { year, month: m } = parseISODate(`${month}-01`)

  const daily = dailyExpenses(month, view.transactions)
  const prevDaily = dailyExpenses(prevView.month, prevView.transactions)
  const current = cumulative(daily)
  const previous = cumulative(prevDaily)
  const hasPrevious = prevDaily.some((v) => v > 0)
  const lastDay = monthKeyOf(today) === month ? parseISODate(today).day : daily.length

  const pace = current.slice(0, lastDay).map((currentCents, i) => ({
    day: i + 1,
    currentCents,
    previousCents: hasPrevious ? previous[Math.min(i, previous.length - 1)]! : null,
  }))

  const cards = input.cards.flatMap((card) => {
    const currentStatement = view.statements.find((s) => s.paymentMethodId === card.id) ?? null
    const owed = input.creditPending.filter((t) => t.paymentMethodId === card.id && t.statementMonth !== null && t.statementMonth >= month)
    if (card.archivedAt !== null && !currentStatement && owed.length === 0) return []
    const byMonth = new Map<MonthKey, number>()
    for (const t of owed) byMonth.set(t.statementMonth!, (byMonth.get(t.statementMonth!) ?? 0) + t.amountCents)
    const months = [...byMonth.keys()].sort()
    return [{
      paymentMethodId: card.id,
      currentStatement,
      upcoming: months.filter((k) => k > month).map((k) => ({ month: k, totalCents: byMonth.get(k)! })),
      remainingCents: owed.reduce((s, t) => s + t.amountCents, 0),
      endsMonth: months.at(-1) ?? null,
    }]
  })

  return {
    pace,
    byCategory: view.totals.byCategory,
    history: input.history.map((h) => ({ month: h.month, incomeCents: h.totals.incomeCents, expenseCents: h.totals.expenseCents, freeCents: h.totals.freeCents })),
    daily: daily.map((expenseCents, i) => ({ date: toISODate(year, m, i + 1), expenseCents })),
    cards,
  }
}
