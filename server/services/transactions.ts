import { and, eq, lte, sql } from 'drizzle-orm'
import { tokenize } from '../../shared/parser/index.ts'
import type { TransactionCreate, TransactionUpdate } from '../../shared/schemas.ts'
import { statementFor } from '../../shared/statement.ts'
import type { ISODate, Kind, MonthKey, PaymentMethod, Transaction } from '../../shared/types.ts'
import { categories, parserMemory, paymentMethods, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { DomainError } from './errors.ts'
import { isUuid, selectTransactions, toPaymentMethod, toTransaction } from './mappers.ts'

/** Status inicial (spec 5.2): data futura ou crédito nascem `pending`; pix, débito e dinheiro, `paid`. */
export function initialStatus(date: ISODate, today: ISODate, method: PaymentMethod | null): 'paid' | 'pending' {
  if (date > today) return 'pending'
  return method?.kind === 'credit' ? 'pending' : 'paid'
}

/** Mês da fatura de uma compra no crédito; `null` para qualquer outra forma ou receita. */
export function statementMonthFor(date: ISODate, kind: Kind, method: PaymentMethod | null): MonthKey | null {
  if (kind !== 'expense' || method?.kind !== 'credit' || method.closingDay === null || method.dueDay === null) return null
  return statementFor(date, method.closingDay, method.dueDay).month
}

/** Cada palavra do título conta +1 para a categoria confirmada. */
export async function learnMemory(db: Db, title: string, categoryId: string): Promise<void> {
  const tokens = [...new Set(tokenize(title))]
  if (tokens.length === 0) return
  await db
    .insert(parserMemory)
    .values(tokens.map((token) => ({ token, categoryId, hits: 1 })))
    .onConflictDoUpdate({ target: [parserMemory.token, parserMemory.categoryId], set: { hits: sql`${parserMemory.hits} + 1` } })
}

/** Forma de pagamento por id: null se `id` é null, undefined se não existe. */
export async function methodOf(db: Db, id: string | null): Promise<PaymentMethod | null | undefined> {
  if (!id) return null
  const [pm] = isUuid(id) ? await db.select().from(paymentMethods).where(eq(paymentMethods.id, id)) : []
  return pm ? toPaymentMethod(pm) : undefined
}

async function categoryExists(db: Db, id: string | null): Promise<boolean> {
  if (!id) return true
  const [cat] = isUuid(id) ? await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id)) : []
  return !!cat
}

/** Transação visível (ocorrências `skipped` não contam). */
export async function getVisibleTransaction(db: Db, id: string) {
  if (!isUuid(id)) return null
  const [row] = await selectTransactions(db).where(and(eq(transactions.id, id), eq(transactions.skipped, false)))
  return row ?? null
}

/** Formulário completo (POST /transactions). Sem `status`, aplica a regra de status inicial. */
export async function createTransaction(db: Db, body: Omit<TransactionCreate, 'clientId'> & { clientId?: string | null }, today: ISODate): Promise<Transaction> {
  const categoryId = body.categoryId ?? null
  const paymentMethodId = body.paymentMethodId ?? null
  const method = await methodOf(db, paymentMethodId)
  if (method === undefined) throw new DomainError(422, 'unknown_payment_method')
  if (!(await categoryExists(db, categoryId))) throw new DomainError(422, 'unknown_category')
  const [row] = await db
    .insert(transactions)
    .values({
      ...body,
      categoryId,
      paymentMethodId,
      note: body.note ?? null,
      clientId: body.clientId ?? null,
      status: body.status ?? initialStatus(body.date, today, method),
      statementMonth: statementMonthFor(body.date, body.kind, method),
    })
    .returning()
  if (categoryId) await learnMemory(db, body.title, categoryId)
  return toTransaction({ ...row!, installmentCount: null })
}

/** PATCH /transactions/:id: mudar data, tipo ou cartão recalcula `statementMonth`. */
export async function updateTransaction(db: Db, id: string, body: TransactionUpdate): Promise<Transaction> {
  const current = await getVisibleTransaction(db, id)
  if (!current) throw new DomainError(404, 'not_found')
  const merged = { ...current, ...body }
  const method = await methodOf(db, merged.paymentMethodId)
  if (method === undefined) throw new DomainError(422, 'unknown_payment_method')
  if (body.categoryId !== undefined && !(await categoryExists(db, body.categoryId))) throw new DomainError(422, 'unknown_category')
  const [row] = await db
    .update(transactions)
    .set({ ...body, statementMonth: statementMonthFor(merged.date, merged.kind, method) })
    .where(eq(transactions.id, current.id))
    .returning()
  if (body.categoryId && body.categoryId !== current.categoryId) await learnMemory(db, merged.title, body.categoryId)
  return toTransaction({ ...row!, installmentCount: current.installmentCount })
}

/** Apaga; ocorrência de recorrência vira `skipped` (fica só no banco para não ser recriada). */
export async function deleteTransaction(db: Db, id: string): Promise<void> {
  const current = await getVisibleTransaction(db, id)
  if (!current) throw new DomainError(404, 'not_found')
  if (current.recurrenceId) await db.update(transactions).set({ skipped: true }).where(eq(transactions.id, current.id))
  else await db.delete(transactions).where(eq(transactions.id, current.id))
}

/**
 * Fechamento, vencimento ou tipo do cartão mudou: recalcula a fatura das compras ainda não pagas.
 * Se deixou de ser crédito, zera statement_month de todas e marca como pagas as que já passaram.
 */
export async function recalcStatements(db: Db, method: PaymentMethod, today: string): Promise<void> {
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
