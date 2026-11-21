import { monthKeyOf } from '@shared/dates.ts'
import { countBetweenMonths, splitInstallments } from '@shared/installments.ts'
import { MAX_CENTS } from '@shared/money.ts'
import type { InstallmentCreate, InstallmentUpdate } from '@shared/schemas.ts'
import { statementFor } from '@shared/statement.ts'
import type { ISODate, InstallmentSummary, PaymentMethod, Transaction } from '@shared/types.ts'
import { ApiError } from './client.ts'
import { statementMonthFor, type InstallmentPlan, type MockSeed } from './seed.ts'

interface Deps {
  db: MockSeed
  today: () => ISODate
  nowIso: () => string
  newId: (prefix: string) => string
}

/** Parcelamentos por tabela no mock, com as regras da A12. */
export function createInstallmentsMock({ db, today, nowIso, newId }: Deps) {
  const card = (id: string | null) => db.paymentMethods.find((p) => p.id === id)

  function summary(plan: InstallmentPlan): InstallmentSummary {
    const txs = db.transactions
      .filter((t) => t.installmentPlanId === plan.id)
      .sort((a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0))
    const items = txs.map((t) => ({
      transactionId: t.id,
      number: t.installmentNumber ?? 0,
      date: t.date,
      statementMonth: t.statementMonth,
      amountCents: t.amountCents,
      status: t.status,
    }))
    return {
      plan: { ...plan },
      paidCount: items.filter((i) => i.status === 'paid').length,
      totalCount: plan.count,
      remainingCents: items.filter((i) => i.status === 'pending').reduce((s, i) => s + i.amountCents, 0),
      firstMonth: monthKeyOf(items[0]?.date ?? plan.firstDate),
      lastMonth: monthKeyOf(items.at(-1)?.date ?? plan.firstDate),
      paymentMethodId: plan.paymentMethodId,
      items,
    }
  }

  function find(id: string) {
    const p = db.installmentPlans.find((x) => x.id === id)
    if (!p) throw new ApiError(404, 'not_found')
    return p
  }

  /** Parcela de fatura já vencida nasce paga; o resto, pendente. */
  function statusFor(date: ISODate, pm: PaymentMethod): 'paid' | 'pending' {
    if (pm.closingDay === null || pm.dueDay === null) return 'pending'
    return statementFor(date, pm.closingDay, pm.dueDay).dueDate < today() ? 'paid' : 'pending'
  }

  return {
    list(): InstallmentSummary[] {
      return db.installmentPlans.map(summary)
    },
    create(b: InstallmentCreate): InstallmentSummary {
      const pm = card(b.paymentMethodId)
      if (!pm || pm.kind !== 'credit' || pm.archivedAt) throw new ApiError(422, 'not_credit_card')
      if (b.categoryId && !db.categories.some((c) => c.id === b.categoryId)) throw new ApiError(422, 'unknown_category')
      const count = b.count ?? countBetweenMonths(b.firstMonth, b.lastMonth!)
      const total = b.amountMode === 'each' ? b.amountCents * count : b.amountCents
      if (total > MAX_CENTS) throw new ApiError(422, 'amount_too_large')
      if (total < count) throw new ApiError(422, 'installment_too_small')
      const firstDate = `${b.firstMonth}-01`
      const plan: InstallmentPlan = {
        id: newId('plan'),
        title: b.title,
        totalCents: total,
        count,
        firstDate,
        categoryId: b.categoryId ?? null,
        paymentMethodId: pm.id,
      }
      db.installmentPlans.push(plan)
      const createdAt = nowIso()
      for (const p of splitInstallments(total, count, firstDate)) {
        const t: Transaction = {
          id: newId('tx'),
          clientId: null,
          title: plan.title,
          amountCents: p.amountCents,
          kind: 'expense',
          date: p.date,
          categoryId: plan.categoryId,
          paymentMethodId: pm.id,
          status: statusFor(p.date, pm),
          note: null,
          installmentPlanId: plan.id,
          installmentNumber: p.number,
          installmentCount: count,
          recurrenceId: null,
          recurrenceMonth: null,
          statementMonth: statementMonthFor(p.date, pm),
          createdAt,
        }
        db.transactions.push(t)
      }
      return summary(plan)
    },
    update(id: string, b: InstallmentUpdate): InstallmentSummary {
      const plan = find(id)
      if (b.categoryId && !db.categories.some((c) => c.id === b.categoryId)) throw new ApiError(422, 'unknown_category')
      if (b.title !== undefined) plan.title = b.title
      if (b.categoryId !== undefined) plan.categoryId = b.categoryId
      for (const t of db.transactions) {
        if (t.installmentPlanId !== id) continue
        if (b.title !== undefined) t.title = b.title
        if (b.categoryId !== undefined) t.categoryId = b.categoryId
      }
      return summary(plan)
    },
  }
}
