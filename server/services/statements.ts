import { and, eq } from 'drizzle-orm'
import { addMonthsToKey, APP_TZ, monthName, todayIn } from '../../shared/dates.ts'
import type { MonthKey, Statement } from '../../shared/types.ts'
import { paymentMethods, statementPayments, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { DomainError } from './entries.ts'
import { statementDates, statementsFor } from './month-view.ts'

async function current(db: Db, paymentMethodId: string, month: MonthKey, now: Date): Promise<Statement | undefined> {
  return (await statementsFor(db, month, todayIn(APP_TZ, now))).find((s) => s.paymentMethodId === paymentMethodId)
}

/**
 * Paga a fatura. Sem valor (ou valor ≥ total) paga tudo. Valor menor: marca tudo como pago e cria na
 * fatura seguinte um "Saldo da fatura de <mês>" com a diferença (`carryover`, não conta em "livres").
 */
export async function payStatement(db: Db, paymentMethodId: string, month: MonthKey, amountCents: number | undefined, now: Date): Promise<Statement> {
  const before = await current(db, paymentMethodId, month, now)
  if (!before) throw new DomainError(404, 'not_found')
  const [card] = await db.select().from(paymentMethods).where(eq(paymentMethods.id, paymentMethodId))
  const total = before.totalCents
  const paidCents = amountCents === undefined || amountCents >= total ? total : amountCents

  await db.transaction(async (tx) => {
    const t = tx as unknown as Db
    await unpayInside(t, paymentMethodId, month)
    await t
      .update(transactions)
      .set({ status: 'paid' })
      .where(and(eq(transactions.paymentMethodId, paymentMethodId), eq(transactions.statementMonth, month), eq(transactions.skipped, false)))
    let carryoverTransactionId: string | null = null
    if (paidCents < total) {
      const next = addMonthsToKey(month, 1)
      const { closingDate } = statementDates(next, card!.closingDay!, card!.dueDay!)
      const [row] = await t
        .insert(transactions)
        .values({
          title: `Saldo da fatura de ${monthName(month)}`,
          amountCents: total - paidCents,
          kind: 'expense',
          date: closingDate,
          categoryId: null,
          paymentMethodId,
          status: 'pending',
          statementMonth: next,
          carryover: true,
        })
        .returning({ id: transactions.id })
      carryoverTransactionId = row!.id
    }
    await t.insert(statementPayments).values({ paymentMethodId, month, paidAt: now, paidCents, carryoverTransactionId })
  })
  return (await current(db, paymentMethodId, month, now))!
}

/** Desfaz o pagamento: volta as compras para pending e apaga o saldo levado para a fatura seguinte. */
export async function unpayStatement(db: Db, paymentMethodId: string, month: MonthKey, now: Date): Promise<Statement> {
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db
    await unpayInside(t, paymentMethodId, month)
    await t
      .update(transactions)
      .set({ status: 'pending' })
      .where(and(eq(transactions.paymentMethodId, paymentMethodId), eq(transactions.statementMonth, month), eq(transactions.skipped, false)))
  })
  const s = await current(db, paymentMethodId, month, now)
  if (!s) throw new DomainError(404, 'not_found')
  return s
}

/** Apaga o registro de pagamento e o saldo que ele criou (se houver). */
async function unpayInside(db: Db, paymentMethodId: string, month: MonthKey): Promise<void> {
  const [payment] = await db
    .delete(statementPayments)
    .where(and(eq(statementPayments.paymentMethodId, paymentMethodId), eq(statementPayments.month, month)))
    .returning()
  if (payment?.carryoverTransactionId) await db.delete(transactions).where(eq(transactions.id, payment.carryoverTransactionId))
}
