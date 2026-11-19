import { describe, expect, it } from 'vitest'
import { computeMonthTotals } from './month.ts'
import type { Category, Transaction } from './types.ts'

const tx = (p: Partial<Transaction> & Pick<Transaction, 'id' | 'amountCents' | 'kind' | 'date'>): Transaction => ({
  clientId: null,
  title: 'x',
  categoryId: null,
  paymentMethodId: null,
  status: 'paid',
  note: null,
  installmentPlanId: null,
  installmentNumber: null,
  installmentCount: null,
  recurrenceId: null,
  recurrenceMonth: null,
  statementMonth: null,
  createdAt: '2026-11-01T12:00:00Z',
  ...p,
})

const cat = (id: string, budget: number | null, archivedAt: string | null = null): Category => ({
  id, name: id, color: '#E4572E', emoji: '', keywords: [], monthlyBudgetCents: budget, archivedAt,
})

const categories = [cat('comer-fora', 50000), cat('casa', null), cat('mercado', 80000), cat('velha', 1000, '2026-01-01T00:00:00Z')]

describe('computeMonthTotals', () => {
  it('competência: crédito conta no mês da compra; outros meses ficam fora', () => {
    const txs = [
      tx({ id: '1', kind: 'income', amountCents: 500000, date: '2026-11-05' }),
      tx({ id: '2', kind: 'expense', amountCents: 3200, date: '2026-11-19', paymentMethodId: 'pix', categoryId: 'comer-fora' }),
      tx({ id: '3', kind: 'expense', amountCents: 20000, date: '2026-11-10', paymentMethodId: 'nubank', status: 'pending', statementMonth: '2026-12', categoryId: 'casa' }),
      tx({ id: '4', kind: 'expense', amountCents: 9999, date: '2026-10-31' }),
    ]
    expect(computeMonthTotals('2026-11', txs, categories)).toMatchObject({ incomeCents: 500000, expenseCents: 23200, freeCents: 476800 })
  })

  it('projeções contam', () => {
    const txs = [
      tx({ id: '1', kind: 'income', amountCents: 100000, date: '2026-12-05', projected: true }),
      tx({ id: '2', kind: 'expense', amountCents: 150000, date: '2026-12-10', projected: true, status: 'pending' }),
    ]
    expect(computeMonthTotals('2026-12', txs, categories)).toMatchObject({ incomeCents: 100000, expenseCents: 150000, freeCents: -50000 })
  })

  it('byCategory agrupa despesas, traz a meta, inclui metas sem gasto e uma linha para sem categoria', () => {
    const txs = [
      tx({ id: '1', kind: 'expense', amountCents: 3200, date: '2026-11-19', categoryId: 'comer-fora' }),
      tx({ id: '2', kind: 'expense', amountCents: 1800, date: '2026-11-18', categoryId: 'comer-fora' }),
      tx({ id: '3', kind: 'expense', amountCents: 4500, date: '2026-11-17', categoryId: null }),
      tx({ id: '4', kind: 'expense', amountCents: 20000, date: '2026-11-10', categoryId: 'casa' }),
      tx({ id: '5', kind: 'income', amountCents: 500000, date: '2026-11-05', categoryId: 'casa' }),
    ]
    const { byCategory } = computeMonthTotals('2026-11', txs, categories)
    expect(byCategory).toEqual([
      { categoryId: 'casa', spentCents: 20000, budgetCents: null },
      { categoryId: 'comer-fora', spentCents: 5000, budgetCents: 50000 },
      { categoryId: null, spentCents: 4500, budgetCents: null },
      { categoryId: 'mercado', spentCents: 0, budgetCents: 80000 },
    ])
  })

  it('mês vazio', () => {
    expect(computeMonthTotals('2026-11', [], [])).toEqual({ incomeCents: 0, expenseCents: 0, freeCents: 0, byCategory: [] })
  })
})
