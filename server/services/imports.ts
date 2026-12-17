import { and, eq, inArray } from 'drizzle-orm'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import type { ImportResult, importBodySchema } from '../../shared/schemas.ts'
import { statementFor } from '../../shared/statement.ts'
import type { z } from 'zod'
import { categories, statementPayments, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { DomainError } from './errors.ts'
import { isUuid } from './mappers.ts'
import { initialStatus, learnMemory, methodOf } from './transactions.ts'

type ImportBody = z.output<typeof importBodySchema>

/**
 * Importa um lote (fatura ou extrato) numa transação só. Linhas cujo `clientId` já existe são
 * puladas, então reimportar o mesmo arquivo não duplica nada.
 *
 * No cartão de crédito, despesas e créditos de ajuste vão para `statementMonth` (a fatura do
 * arquivo) e nascem pagos se essa fatura já foi paga. Fora do crédito vale a regra de status inicial.
 */
export async function importTransactions(db: Db, body: ImportBody, now: Date): Promise<ImportResult> {
  const today = todayIn(APP_TZ, now)
  const method = await methodOf(db, body.paymentMethodId)
  if (method === undefined) throw new DomainError(422, 'unknown_payment_method')
  const isCredit = method?.kind === 'credit'
  if (body.statementMonth && !isCredit) throw new DomainError(422, 'not_credit_card')

  const categoryIds = [...new Set(body.items.map((i) => i.categoryId).filter((id): id is string => !!id))]
  if (categoryIds.length) {
    if (!categoryIds.every(isUuid)) throw new DomainError(422, 'unknown_category')
    const found = await db.select({ id: categories.id }).from(categories).where(inArray(categories.id, categoryIds))
    if (found.length !== categoryIds.length) throw new DomainError(422, 'unknown_category')
  }

  const clientIds = body.items.map((i) => i.clientId)
  if (new Set(clientIds).size !== clientIds.length) throw new DomainError(422, 'duplicate_client_id')

  return db.transaction(async (tx) => {
    const t = tx as unknown as Db
    const existing = new Set(
      (await t.select({ clientId: transactions.clientId }).from(transactions).where(inArray(transactions.clientId, clientIds))).map((r) => r.clientId),
    )
    const fresh = body.items.filter((i) => !existing.has(i.clientId))
    if (fresh.length === 0) return { created: 0, skipped: body.items.length }

    const paidStatement =
      isCredit && body.statementMonth
        ? (await t
            .select({ month: statementPayments.month })
            .from(statementPayments)
            .where(and(eq(statementPayments.paymentMethodId, method.id), eq(statementPayments.month, body.statementMonth)))).length > 0
        : false

    await t.insert(transactions).values(
      fresh.map((i) => {
        const onStatement = isCredit && (i.kind === 'expense' || i.adjustment)
        const statementMonth = onStatement ? (body.statementMonth ?? statementFor(i.date, method.closingDay!, method.dueDay!).month) : null
        return {
          clientId: i.clientId,
          title: i.title,
          amountCents: i.amountCents,
          kind: i.kind,
          date: i.date,
          categoryId: i.categoryId,
          paymentMethodId: method?.id ?? null,
          status: onStatement ? (paidStatement ? ('paid' as const) : ('pending' as const)) : initialStatus(i.date, today, method),
          statementMonth,
          adjustment: onStatement && i.adjustment,
        }
      }),
    )
    for (const i of fresh) if (i.categoryId) await learnMemory(t, i.title, i.categoryId)
    return { created: fresh.length, skipped: body.items.length - fresh.length }
  })
}
