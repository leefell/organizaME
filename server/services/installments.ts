import { asc, eq, inArray } from 'drizzle-orm'
import { addMonthsClamped, APP_TZ, monthKeyOf, todayIn } from '../../shared/dates.ts'
import { countBetweenMonths, splitInstallments } from '../../shared/installments.ts'
import { MAX_CENTS } from '../../shared/money.ts'
import type { InstallmentCreate } from '../../shared/schemas.ts'
import { statementFor } from '../../shared/statement.ts'
import type { InstallmentSummary } from '../../shared/types.ts'
import { categories, installmentPlans, paymentMethods, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { DomainError } from './entries.ts'
import { isUuid, toPaymentMethod } from './mappers.ts'

type PlanRow = typeof installmentPlans.$inferSelect
type TxRow = typeof transactions.$inferSelect

function summarize(plan: PlanRow, txs: TxRow[]): InstallmentSummary {
  const items = txs
    .filter((t) => t.installmentPlanId === plan.id)
    .sort((a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0))
    .map((t) => ({ transactionId: t.id, number: t.installmentNumber!, date: t.date, statementMonth: t.statementMonth, amountCents: t.amountCents, status: t.status }))
  return {
    plan: { id: plan.id, title: plan.title, totalCents: plan.totalCents, count: plan.count, firstDate: plan.firstDate, categoryId: plan.categoryId, paymentMethodId: plan.paymentMethodId },
    paidCount: items.filter((i) => i.status === 'paid').length,
    totalCount: plan.count,
    remainingCents: items.filter((i) => i.status === 'pending').reduce((s, i) => s + i.amountCents, 0),
    firstMonth: monthKeyOf(plan.firstDate),
    lastMonth: monthKeyOf(addMonthsClamped(plan.firstDate, plan.count - 1)),
    paymentMethodId: plan.paymentMethodId,
    items,
  }
}

/** Planos com as parcelas; `ids` filtra. Mais recentes primeiro. */
export async function listInstallments(db: Db, ids?: string[]): Promise<InstallmentSummary[]> {
  const plans = ids
    ? await db.select().from(installmentPlans).where(inArray(installmentPlans.id, ids))
    : await db.select().from(installmentPlans).orderBy(asc(installmentPlans.createdAt))
  if (plans.length === 0) return []
  const txs = await db.select().from(transactions).where(inArray(transactions.installmentPlanId, plans.map((p) => p.id)))
  return plans.map((p) => summarize(p, txs)).reverse()
}

async function assertCategory(db: Db, id: string | null | undefined) {
  if (!id) return
  const [cat] = isUuid(id) ? await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id)) : []
  if (!cat) throw new DomainError(422, 'unknown_category')
}

/**
 * Cadastra um parcelamento já existente pela tabela. Cada parcela tem data no dia 1 do seu mês
 * (`firstMonth` = mês da compra), e a fatura sai de `statementFor` como em qualquer compra.
 * Parcela cuja fatura já venceu (vencimento < hoje) nasce paga; as demais, pendentes.
 */
export async function createInstallmentPlan(db: Db, body: InstallmentCreate, now: Date): Promise<InstallmentSummary> {
  const [pmRow] = isUuid(body.paymentMethodId) ? await db.select().from(paymentMethods).where(eq(paymentMethods.id, body.paymentMethodId)) : []
  const method = pmRow ? toPaymentMethod(pmRow) : null
  if (!method || method.archivedAt) throw new DomainError(422, 'unknown_payment_method')
  if (method.kind !== 'credit' || method.closingDay === null || method.dueDay === null) throw new DomainError(422, 'not_credit_card')
  const { closingDay, dueDay } = method
  const categoryId = body.categoryId ?? null
  await assertCategory(db, categoryId)

  const count = body.count ?? countBetweenMonths(body.firstMonth, body.lastMonth!)
  const total = body.amountMode === 'each' ? body.amountCents * count : body.amountCents
  if (total > MAX_CENTS) throw new DomainError(422, 'amount_too_large')
  if (total < count) throw new DomainError(422, 'installment_too_small')

  const today = todayIn(APP_TZ, now)
  const firstDate = `${body.firstMonth}-01`
  const planId = await db.transaction(async (tx) => {
    const [plan] = await tx
      .insert(installmentPlans)
      .values({ title: body.title, totalCents: total, count, firstDate, categoryId, paymentMethodId: method.id })
      .returning()
    await tx.insert(transactions).values(
      splitInstallments(total, count, firstDate).map((p) => {
        const st = statementFor(p.date, closingDay, dueDay)
        return {
          title: body.title,
          amountCents: p.amountCents,
          kind: 'expense' as const,
          date: p.date,
          categoryId,
          paymentMethodId: method.id,
          status: st.dueDate < today ? ('paid' as const) : ('pending' as const),
          installmentPlanId: plan!.id,
          installmentNumber: p.number,
          statementMonth: st.month,
        }
      }),
    )
    return plan!.id
  })
  return (await listInstallments(db, [planId]))[0]!
}

/** Muda título e/ou categoria do plano e de todas as parcelas. */
export async function updateInstallmentPlan(db: Db, id: string, body: { title?: string; categoryId?: string | null }): Promise<InstallmentSummary> {
  if (!isUuid(id)) throw new DomainError(404, 'not_found')
  await assertCategory(db, body.categoryId)
  const patch = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined))
  if (Object.keys(patch).length > 0) {
    await db.transaction(async (tx) => {
      await tx.update(installmentPlans).set(patch).where(eq(installmentPlans.id, id))
      await tx.update(transactions).set(patch).where(eq(transactions.installmentPlanId, id))
    })
  }
  const [sum] = await listInstallments(db, [id])
  if (!sum) throw new DomainError(404, 'not_found')
  return sum
}
