import { monthKeyOf } from './dates.ts'
import type { Category, MonthKey, MonthTotals, Transaction } from './types.ts'

/**
 * Totais do mês pelo regime de competência (spec 5.1): conta tudo cuja **data** cai no mês,
 * pago ou pendente, projeções incluídas, compras no crédito no mês da compra. Faturas não entram, nem o
 * saldo de fatura paga em parte (`carryover`), que já contou no mês da compra.
 * `byCategory`: despesas agrupadas por categoria (linha `null` = sem categoria) mais as categorias
 * ativas com meta e sem gasto, em ordem de gasto decrescente (empate: id, com `null` por último).
 */
export function computeMonthTotals(month: MonthKey, txs: Transaction[], categories: Category[]): MonthTotals {
  let incomeCents = 0
  let expenseCents = 0
  const spent = new Map<string | null, number>()

  for (const t of txs) {
    if (monthKeyOf(t.date) !== month || t.carryover) continue
    if (t.kind === 'income') {
      incomeCents += t.amountCents
    } else {
      expenseCents += t.amountCents
      spent.set(t.categoryId, (spent.get(t.categoryId) ?? 0) + t.amountCents)
    }
  }

  const budgets = new Map(categories.map((c) => [c.id, c.monthlyBudgetCents]))
  for (const c of categories) {
    if (c.archivedAt === null && c.monthlyBudgetCents !== null && !spent.has(c.id)) spent.set(c.id, 0)
  }

  const byCategory = [...spent.entries()]
    .map(([categoryId, spentCents]) => ({
      categoryId,
      spentCents,
      budgetCents: categoryId === null ? null : (budgets.get(categoryId) ?? null),
    }))
    .sort((a, b) => b.spentCents - a.spentCents || compareIds(a.categoryId, b.categoryId))

  return { incomeCents, expenseCents, freeCents: incomeCents - expenseCents, byCategory }
}

function compareIds(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a < b ? -1 : 1
}
