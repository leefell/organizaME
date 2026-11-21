import { and, eq, gte, lt } from 'drizzle-orm'
import { addMonthsToKey, clampDay, monthKeyOf, parseISODate } from '../../shared/dates.ts'
import { computeMonthTotals } from '../../shared/month.ts'
import { statementFor } from '../../shared/statement.ts'
import type { ISODate, MonthKey, MonthView, PaymentMethod, Recurrence, Statement, Transaction } from '../../shared/types.ts'
import { categories, paymentMethods, recurrences, statementPayments, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { selectTransactions, toCategory, toPaymentMethod, toRecurrence, toTransaction } from './mappers.ts'
import { statementMonthFor } from './transactions.ts'

const dateIn = (month: MonthKey, day: number): ISODate => {
  const { year, month: m } = parseISODate(`${month}-01`)
  return clampDay(year, m, day)
}

/** Data da ocorrência da recorrência no mês, ou null se cair fora de [startsOn, endsOn]. */
export function occurrenceDate(r: Recurrence, month: MonthKey): ISODate | null {
  if (!r.active) return null
  const d = dateIn(month, r.dayOfMonth)
  if (d < r.startsOn) return null
  if (r.endsOn && d > r.endsOn) return null
  return d
}

function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = []
  for (let m = from; m <= to; m = addMonthsToKey(m, 1)) out.push(m)
  return out
}

/**
 * Grava (idempotente) as ocorrências das recorrências desde o início até `month`, só até o mês atual.
 * A chave única (recurrence_id, recurrence_month) impede duplicar; ocorrências `skipped` não voltam.
 */
export async function materializeRecurrences(db: Db, month: MonthKey, today: ISODate): Promise<void> {
  const until = month < monthKeyOf(today) ? month : monthKeyOf(today)
  const [recs, pms] = await Promise.all([db.select().from(recurrences).where(eq(recurrences.active, true)), db.select().from(paymentMethods)])
  const methods = new Map(pms.map((p) => [p.id, toPaymentMethod(p)]))
  const rows: (typeof transactions.$inferInsert)[] = []
  for (const row of recs) {
    const r = toRecurrence(row)
    const method = r.paymentMethodId ? (methods.get(r.paymentMethodId) ?? null) : null
    for (const m of monthsBetween(monthKeyOf(r.startsOn), until)) {
      const date = occurrenceDate(r, m)
      if (!date) continue
      rows.push({
        title: r.title,
        amountCents: r.amountCents,
        kind: r.kind,
        date,
        categoryId: r.categoryId,
        paymentMethodId: r.paymentMethodId,
        status: 'pending',
        recurrenceId: r.id,
        recurrenceMonth: m,
        statementMonth: statementMonthFor(date, r.kind, method),
      })
    }
  }
  if (rows.length > 0) await db.insert(transactions).values(rows).onConflictDoNothing()
}

/** Ocorrências virtuais (não gravadas) das recorrências num mês futuro. */
function projections(recs: Recurrence[], month: MonthKey, methods: Map<string, PaymentMethod>, now: Date): Transaction[] {
  return recs.flatMap((r) => {
    const date = occurrenceDate(r, month)
    if (!date) return []
    const method = r.paymentMethodId ? (methods.get(r.paymentMethodId) ?? null) : null
    return [{
      id: `proj:${r.id}:${month}`,
      clientId: null,
      title: r.title,
      amountCents: r.amountCents,
      kind: r.kind,
      date,
      categoryId: r.categoryId,
      paymentMethodId: r.paymentMethodId,
      status: 'pending' as const,
      note: null,
      installmentPlanId: null,
      installmentNumber: null,
      installmentCount: null,
      recurrenceId: r.id,
      recurrenceMonth: month,
      statementMonth: statementMonthFor(date, r.kind, method),
      projected: true as const,
      createdAt: now.toISOString(),
    }]
  })
}

/** Datas de fechamento e vencimento da fatura que vence no mês `month`. */
export function statementDates(month: MonthKey, closingDay: number, dueDay: number): { closingDate: ISODate; dueDate: ISODate } {
  for (const m of [month, addMonthsToKey(month, -1), addMonthsToKey(month, -2)]) {
    const closing = dateIn(m, closingDay)
    const s = statementFor(closing, closingDay, dueDay)
    if (s.month === month) return { closingDate: s.closingDate, dueDate: s.dueDate }
  }
  return { closingDate: dateIn(addMonthsToKey(month, -1), closingDay), dueDate: dateIn(month, dueDay) }
}

/**
 * Faturas que vencem em `month`, por cartão: open até o fechamento, closed depois, paid com tudo pago.
 * Total = despesas − créditos de ajuste (receita com `adjustment`), nunca abaixo de zero.
 */
export async function statementsFor(db: Db, month: MonthKey, today: ISODate, extra: Transaction[] = []): Promise<Statement[]> {
  const [pms, rows, payments] = await Promise.all([
    db.select().from(paymentMethods).where(eq(paymentMethods.kind, 'credit')),
    selectTransactions(db).where(and(eq(transactions.statementMonth, month), eq(transactions.skipped, false))),
    db.select().from(statementPayments).where(eq(statementPayments.month, month)),
  ])
  const txs = [...rows.map(toTransaction), ...extra.filter((t) => t.statementMonth === month)]
  return pms.flatMap((pm) => {
    const items = txs.filter((t) => t.paymentMethodId === pm.id && (t.kind === 'expense' || t.adjustment))
    if (items.length === 0 || pm.closingDay === null || pm.dueDay === null) return []
    const { closingDate, dueDate } = statementDates(month, pm.closingDay, pm.dueDay)
    const status: Statement['status'] = items.every((t) => t.status === 'paid') ? 'paid' : today <= closingDate ? 'open' : 'closed'
    const payment = payments.find((p) => p.paymentMethodId === pm.id)
    return [{
      paymentMethodId: pm.id,
      month,
      closingDate,
      dueDate,
      totalCents: Math.max(0, items.reduce((s, t) => s + (t.kind === 'expense' ? t.amountCents : -t.amountCents), 0)),
      status,
      paidAt: payment ? payment.paidAt.toISOString() : null,
      paidCents: payment ? payment.paidCents : null,
    }]
  })
}

/** Visão do mês: materializa recorrências se `month <= mês atual`; projeta se futuro. */
export async function getMonthView(db: Db, month: MonthKey, today: ISODate, now = new Date()): Promise<MonthView> {
  const future = month > monthKeyOf(today)
  if (!future) await materializeRecurrences(db, month, today)

  const [rows, cats, recRows, pms] = await Promise.all([
    selectTransactions(db).where(and(gte(transactions.date, `${month}-01`), lt(transactions.date, `${addMonthsToKey(month, 1)}-01`), eq(transactions.skipped, false))),
    db.select().from(categories),
    db.select().from(recurrences).where(eq(recurrences.active, true)),
    db.select().from(paymentMethods),
  ])
  const recs = recRows.map(toRecurrence)
  const methods = new Map(pms.map((p) => [p.id, toPaymentMethod(p)]))
  const projected = future ? projections(recs, month, methods, now) : []
  const txs = [...rows.map(toTransaction), ...projected].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

  return {
    month,
    totals: computeMonthTotals(month, txs, cats.map(toCategory)),
    transactions: txs,
    statements: await statementsFor(db, month, today, projected),
    recurrences: recs.filter((r) => occurrenceDate(r, month) !== null),
  }
}
