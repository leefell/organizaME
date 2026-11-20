import { describe, expect, it } from 'vitest'
import { computeMetrics } from './metrics.ts'
import { computeMonthTotals } from './month.ts'
import type { MonthView, PaymentMethod, Statement, Transaction } from './types.ts'

let seq = 0
const tx = (p: Partial<Transaction> & Pick<Transaction, 'amountCents' | 'date'>): Transaction => ({
  id: `t${++seq}`, clientId: null, title: 'x', kind: 'expense', categoryId: null, paymentMethodId: null, status: 'paid', note: null,
  installmentPlanId: null, installmentNumber: null, installmentCount: null, recurrenceId: null, recurrenceMonth: null, statementMonth: null,
  createdAt: '2026-01-01T00:00:00Z', ...p,
})
const view = (month: string, transactions: Transaction[], statements: Statement[] = []): MonthView => ({
  month, transactions, statements, recurrences: [], totals: computeMonthTotals(month, transactions, []),
})
const nubank: PaymentMethod = { id: 'nubank', name: 'Nubank', kind: 'credit', aliases: [], closingDay: 28, dueDay: 5, limitCents: null, archivedAt: null }

describe('computeMetrics', () => {
  it('pace: gasto acumulado por dia; mês anterior até o mesmo dia clampado; mês atual para em hoje', () => {
    const march = view('2026-03', [tx({ amountCents: 1000, date: '2026-03-01' }), tx({ amountCents: 500, date: '2026-03-03' }), tx({ amountCents: 9999, date: '2026-03-02', kind: 'income' })])
    const feb = view('2026-02', [tx({ amountCents: 200, date: '2026-02-02' }), tx({ amountCents: 300, date: '2026-02-28' })])
    const m = computeMetrics({ month: '2026-03', today: '2026-04-10', view: march, prevView: feb, history: [], cards: [], creditPending: [] })
    expect(m.pace).toHaveLength(31)
    expect(m.pace.slice(0, 3)).toEqual([
      { day: 1, currentCents: 1000, previousCents: 0 },
      { day: 2, currentCents: 1000, previousCents: 200 },
      { day: 3, currentCents: 1500, previousCents: 200 },
    ])
    expect(m.pace[30]).toEqual({ day: 31, currentCents: 1500, previousCents: 500 })

    const current = computeMetrics({ month: '2026-03', today: '2026-03-03', view: march, prevView: view('2026-02', []), history: [], cards: [], creditPending: [] })
    expect(current.pace).toHaveLength(3)
    expect(current.pace[0]!.previousCents).toBeNull()
  })

  it('daily traz cada dia do mês; history e byCategory vêm dos totais', () => {
    const v = view('2026-02', [tx({ amountCents: 700, date: '2026-02-10' }), tx({ amountCents: 300, date: '2026-02-10' })])
    const history = [{ month: '2026-01', totals: computeMonthTotals('2026-01', [], []) }, { month: '2026-02', totals: v.totals }]
    const m = computeMetrics({ month: '2026-02', today: '2026-03-01', view: v, prevView: view('2026-01', []), history, cards: [], creditPending: [] })
    expect(m.daily).toHaveLength(28)
    expect(m.daily[9]).toEqual({ date: '2026-02-10', expenseCents: 1000 })
    expect(m.history).toEqual([
      { month: '2026-01', incomeCents: 0, expenseCents: 0, freeCents: 0 },
      { month: '2026-02', incomeCents: 0, expenseCents: 1000, freeCents: -1000 },
    ])
    expect(m.byCategory).toEqual(v.totals.byCategory)
  })

  it('cartões: fatura atual, próximas faturas, quanto ainda deve e quando termina', () => {
    const st: Statement = { paymentMethodId: 'nubank', month: '2026-12', closingDate: '2026-11-28', dueDate: '2026-12-05', totalCents: 12000, status: 'open', paidAt: null, paidCents: null }
    const pending = ['2026-12', '2027-01', '2027-02'].map((m) => tx({ amountCents: 12000, date: '2026-11-19', status: 'pending', paymentMethodId: 'nubank', statementMonth: m }))
    const old = tx({ amountCents: 5000, date: '2026-10-10', status: 'pending', paymentMethodId: 'nubank', statementMonth: '2026-11' })
    const m = computeMetrics({ month: '2026-12', today: '2026-11-20', view: view('2026-12', [], [st]), prevView: view('2026-11', []), history: [], cards: [nubank], creditPending: [...pending, old] })
    expect(m.cards).toEqual([
      {
        paymentMethodId: 'nubank',
        currentStatement: st,
        upcoming: [{ month: '2027-01', totalCents: 12000 }, { month: '2027-02', totalCents: 12000 }],
        remainingCents: 36000,
        endsMonth: '2027-02',
      },
    ])
  })
})

describe('saldo de fatura (carryover)', () => {
  it('não entra em computeMonthTotals', () => {
    const txs = [tx({ amountCents: 1000, date: '2026-12-01' }), tx({ amountCents: 4000, date: '2026-12-01', carryover: true, statementMonth: '2027-01' })]
    expect(computeMonthTotals('2026-12', txs, [])).toMatchObject({ expenseCents: 1000, freeCents: -1000 })
  })
})
