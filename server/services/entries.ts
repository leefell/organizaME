import { eq, sql } from 'drizzle-orm'
import { APP_TZ, monthKeyOf, todayIn } from '../../shared/dates.ts'
import { splitInstallments } from '../../shared/installments.ts'
import { MAX_CENTS } from '../../shared/money.ts'
import { parseEntry, tokenize } from '../../shared/parser/index.ts'
import type { Category, EntryOverrides, EntryResult, Transaction } from '../../shared/types.ts'
import { installmentPlans, parserMemory, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { loadParserContext } from './context.ts'
import { getMonthView } from './month-view.ts'
import { selectTransactions, toTransaction } from './mappers.ts'
import { initialStatus, statementMonthFor } from './transactions.ts'

/** Erro de regra de negócio com o código do contrato (`{ error }`). */
export class DomainError extends Error {
  readonly status: 404 | 409 | 422
  readonly code: string
  constructor(status: 404 | 409 | 422, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

export interface EntryInput {
  text: string
  clientId: string
  overrides?: EntryOverrides
}

/**
 * Salva um lançamento a partir do texto (usado por /entries e /v1/entries). Sempre salva num passo:
 * categoria mais provável ou nenhuma. Idempotente por `clientId`: repetir devolve o mesmo resultado
 * com `created: false`.
 */
export async function createEntry(db: Db, input: EntryInput, now: Date): Promise<EntryResult & { created: boolean }> {
  const today = todayIn(APP_TZ, now)
  const ctx = { ...(await loadParserContext(db)), today }
  const parsed = parseEntry(input.text, ctx)

  const existing = await findByClientId(db, input.clientId)
  if (existing) return { ...(await buildResult(db, existing, parsed, ctx.categories, today)), created: false }

  const o = input.overrides ?? {}
  const amountCents = o.amountCents ?? parsed.amountCents
  if (amountCents === null) throw new DomainError(422, 'missing_amount')
  const kind = o.kind ?? parsed.kind
  const date = o.date ?? parsed.date
  const categoryId = o.categoryId !== undefined ? o.categoryId : parsed.categoryId
  const installments = o.installments !== undefined ? o.installments : parsed.installments

  const category = categoryId ? ctx.categories.find((c) => c.id === categoryId) : null
  if (categoryId && !category) throw new DomainError(422, 'unknown_category')
  const title = (o.title ?? parsed.title) || category?.name || 'Lançamento'

  let methodId = o.paymentMethodId !== undefined ? o.paymentMethodId : parsed.paymentMethodId
  const methodById = (id: string | null) => (id ? (ctx.paymentMethods.find((p) => p.id === id) ?? null) : null)
  if (methodId && !methodById(methodId)) throw new DomainError(422, 'unknown_payment_method')
  if (installments && methodById(methodId)?.kind !== 'credit') methodId = ctx.defaults.creditCardId
  const method = methodById(methodId)
  if (installments && !method) throw new DomainError(422, 'no_credit_card')

  try {
    const rows = await db.transaction(async (tx) => {
      let inserted: (typeof transactions.$inferSelect)[]
      if (installments) {
        const total = installments.mode === 'each' ? amountCents * installments.count : amountCents
        if (total > MAX_CENTS) throw new DomainError(422, 'amount_too_large')
        if (total < installments.count) throw new DomainError(422, 'installment_too_small')
        const [plan] = await tx
          .insert(installmentPlans)
          .values({ title, totalCents: total, count: installments.count, firstDate: date, categoryId, paymentMethodId: methodId })
          .returning()
        inserted = await tx
          .insert(transactions)
          .values(
            splitInstallments(total, installments.count, date).map((p) => ({
              clientId: p.number === 1 ? input.clientId : null,
              title,
              amountCents: p.amountCents,
              kind,
              date: p.date,
              categoryId,
              paymentMethodId: methodId,
              status: 'pending' as const,
              installmentPlanId: plan!.id,
              installmentNumber: p.number,
              statementMonth: statementMonthFor(p.date, kind, method),
            })),
          )
          .returning()
      } else {
        inserted = await tx
          .insert(transactions)
          .values({
            clientId: input.clientId,
            title,
            amountCents,
            kind,
            date,
            categoryId,
            paymentMethodId: methodId,
            status: initialStatus(date, today, method),
            statementMonth: statementMonthFor(date, kind, method),
          })
          .returning()
      }
      if (categoryId) await learnMemory(tx as unknown as Db, title, categoryId)
      return inserted
    })
    const txs = rows.map((r) => toTransaction({ ...r, installmentCount: installments?.count ?? null }))
    return { ...(await buildResult(db, txs, parsed, ctx.categories, today)), created: true }
  } catch (err) {
    // Dois envios simultâneos com o mesmo clientId: o segundo esbarra no unique e devolve o primeiro.
    if (isUniqueViolation(err)) {
      const again = await findByClientId(db, input.clientId)
      if (again) return { ...(await buildResult(db, again, parsed, ctx.categories, today)), created: false }
    }
    throw err
  }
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

async function findByClientId(db: Db, clientId: string): Promise<Transaction[] | null> {
  const [first] = await selectTransactions(db).where(eq(transactions.clientId, clientId))
  if (!first) return null
  if (!first.installmentPlanId) return [toTransaction(first)]
  const all = await selectTransactions(db).where(eq(transactions.installmentPlanId, first.installmentPlanId)).orderBy(transactions.installmentNumber)
  return all.map(toTransaction)
}

async function buildResult(db: Db, txs: Transaction[], parsed: EntryResult['parsed'], cats: Category[], today: string): Promise<EntryResult> {
  const first = txs[0]!
  const month = monthKeyOf(first.date)
  const { totals } = await getMonthView(db, month, today)
  const budget = first.categoryId ? (cats.find((c) => c.id === first.categoryId)?.monthlyBudgetCents ?? null) : null
  const spent = totals.byCategory.find((r) => r.categoryId === first.categoryId)?.spentCents ?? 0
  return {
    transactions: txs,
    parsed,
    feedback: { categoryId: first.categoryId, remainingBudgetCents: budget === null ? null : budget - spent, freeCents: totals.freeCents },
  }
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } }
  return e?.code === '23505' || e?.cause?.code === '23505'
}

