import { describe, expect, it } from 'vitest'
import { buildStories, type StoriesInput } from './stories.ts'
import { computeMonthTotals } from './month.ts'
import type { Category, MonthView, PaymentMethod, Statement, Transaction } from './types.ts'

let seq = 0
const tx = (p: Partial<Transaction> & Pick<Transaction, 'amountCents' | 'date'>): Transaction => ({
  id: `t${++seq}`,
  clientId: null,
  title: 'Item',
  kind: 'expense',
  categoryId: 'casa',
  paymentMethodId: 'pix',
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

const cat = (id: string, name: string, budget: number | null = null): Category => ({
  id, name, color: '#E4572E', emoji: '', keywords: [], monthlyBudgetCents: budget, archivedAt: null,
})
const categories = [cat('casa', 'Casa'), cat('comer-fora', 'Comer fora', 50000), cat('mercado', 'Mercado')]
const paymentMethods: PaymentMethod[] = [
  { id: 'pix', name: 'Pix', kind: 'pix', aliases: [], closingDay: null, dueDay: null, limitCents: null, archivedAt: null },
  { id: 'nubank', name: 'Nubank', kind: 'credit', aliases: [], closingDay: 28, dueDay: 5, limitCents: null, archivedAt: null },
]

const view = (month: string, transactions: Transaction[], statements: Statement[] = []): MonthView => ({
  month, transactions, statements, recurrences: [], totals: computeMonthTotals(month, transactions, categories),
})

const input = (p: Partial<StoriesInput> = {}): StoriesInput => ({
  today: '2026-11-19',
  view: view('2026-11', []),
  prevMonthView: view('2026-10', []),
  yesterdayTxs: [],
  categories,
  paymentMethods,
  streakDays: 0,
  seenKeys: new Set(),
  ...p,
})

describe('buildStories', () => {
  it('nada relevante → nenhuma história', () => {
    expect(buildStories(input())).toEqual([])
  })

  it('pendência vencendo amanhã vem primeiro, com "Marcar como paga"', () => {
    const aluguel = tx({ title: 'Aluguel', amountCents: 150000, date: '2026-11-20', status: 'pending' })
    const semCategoria = tx({ title: 'Coisa', amountCents: 4500, date: '2026-11-18', categoryId: null })
    const stories = buildStories(input({ view: view('2026-11', [semCategoria, aluguel]), yesterdayTxs: [semCategoria] }))
    expect(stories[0]).toMatchObject({
      key: `due:2026-11-19:${aluguel.id}`,
      kind: 'due',
      headline: 'Aluguel vence amanhã',
      detail: 'R$ 1.500,00',
      action: { label: 'Marcar como paga', type: 'mark-paid', payload: { transactionId: aluguel.id } },
    })
  })

  it('vence hoje; pagas, receitas, projeções e compras no crédito não geram "due"', () => {
    const luz = tx({ title: 'Luz', amountCents: 18000, date: '2026-11-19', status: 'pending' })
    const others = [
      tx({ amountCents: 1000, date: '2026-11-19', status: 'paid' }),
      tx({ amountCents: 1000, date: '2026-11-19', status: 'pending', kind: 'income' }),
      tx({ amountCents: 1000, date: '2026-11-20', status: 'pending', projected: true }),
      tx({ amountCents: 1000, date: '2026-11-19', status: 'pending', paymentMethodId: 'nubank', statementMonth: '2026-12' }),
      tx({ amountCents: 1000, date: '2026-11-21', status: 'pending' }),
    ]
    const due = buildStories(input({ view: view('2026-11', [...others, luz]) })).filter((s) => s.kind === 'due')
    expect(due).toHaveLength(1)
    expect(due[0]!.headline).toBe('Luz vence hoje')
  })

  it('último dia do mês: conta de amanhã (mês seguinte) incluída na view gera "due"; "review" ignora outro mês', () => {
    const luz = tx({ title: 'Luz', amountCents: 18000, date: '2026-12-01', status: 'pending', categoryId: null })
    const stories = buildStories(input({ today: '2026-11-30', view: view('2026-11', [luz]) }))
    expect(stories.map((s) => s.kind)).toEqual(['due'])
    expect(stories[0]!.headline).toBe('Luz vence amanhã')
  })

  it('fatura que fecha em 3 dias', () => {
    const st: Statement = { paymentMethodId: 'nubank', month: '2026-12', closingDate: '2026-11-22', dueDate: '2026-12-05', totalCents: 143000, status: 'open', paidAt: null, paidCents: null }
    const [s] = buildStories(input({ view: view('2026-11', [], [st]) }))
    expect(s).toMatchObject({
      key: 'statement:2026-11-19:nubank:2026-12',
      kind: 'statement',
      headline: 'Fatura de dezembro do Nubank fecha em 3 dias',
      detail: 'R$ 1.430,00 até agora',
      action: { type: 'open-month', payload: { month: '2026-12' } },
    })
  })

  it('fatura aberta com total 0 não gera história, nem perto do fechamento', () => {
    const empty: Statement = { paymentMethodId: 'nubank', month: '2026-12', closingDate: '2026-11-20', dueDate: '2026-12-05', totalCents: 0, status: 'open', paidAt: null, paidCents: null }
    expect(buildStories(input({ view: view('2026-11', [], [empty]) }))).toEqual([])
  })

  it('fatura aberta longe do fechamento mostra o total atual; fatura paga não aparece', () => {
    const open: Statement = { paymentMethodId: 'nubank', month: '2026-12', closingDate: '2026-11-28', dueDate: '2026-12-05', totalCents: 50000, status: 'open', paidAt: null, paidCents: null }
    const paid: Statement = { paymentMethodId: 'nubank', month: '2026-11', closingDate: '2026-10-28', dueDate: '2026-11-05', totalCents: 90000, status: 'paid', paidAt: null, paidCents: null }
    const stories = buildStories(input({ view: view('2026-11', [], [open, paid]) }))
    expect(stories).toHaveLength(1)
    expect(stories[0]).toMatchObject({ headline: 'Fatura de dezembro do Nubank: R$ 500,00', detail: 'Fecha em 28/11' })
  })

  it('fatura fechada e não paga que vence em até 3 dias', () => {
    const closed: Statement = { paymentMethodId: 'nubank', month: '2026-11', closingDate: '2026-10-28', dueDate: '2026-11-20', totalCents: 90000, status: 'closed', paidAt: null, paidCents: null }
    const [s] = buildStories(input({ view: view('2026-11', [], [closed]) }))
    expect(s).toMatchObject({
      kind: 'statement',
      headline: 'Fatura de novembro do Nubank vence amanhã',
      action: { label: 'Marcar como paga', type: 'mark-paid', payload: { paymentMethodId: 'nubank', month: '2026-11' } },
    })
  })

  it('ontem: total e maior item', () => {
    const y = [tx({ title: 'Mercado', amountCents: 5000, date: '2026-11-18' }), tx({ title: 'Uber', amountCents: 3600, date: '2026-11-18' }), tx({ title: 'Salário', kind: 'income', amountCents: 500000, date: '2026-11-18' })]
    const [s] = buildStories(input({ yesterdayTxs: y }))
    expect(s).toMatchObject({ key: 'yesterday:2026-11-19', kind: 'yesterday', headline: 'Ontem você gastou R$ 86', detail: 'O maior foi Mercado: R$ 50' })
  })

  it('variação de categoria contra a mesma altura do mês passado', () => {
    const now = [tx({ categoryId: 'comer-fora', amountCents: 30000, date: '2026-11-10' })]
    const prev = [tx({ categoryId: 'comer-fora', amountCents: 10000, date: '2026-10-05' }), tx({ categoryId: 'comer-fora', amountCents: 90000, date: '2026-10-25' })]
    const [s] = buildStories(input({ view: view('2026-11', now), prevMonthView: view('2026-10', prev) }))
    expect(s).toMatchObject({
      key: 'category-shift:2026-11-19:comer-fora',
      kind: 'category-shift',
      headline: 'Comer fora: R$ 200 a mais que em outubro',
      detail: 'Até o dia 19: R$ 300 agora, R$ 100 no mês passado',
    })
  })

  it('variação pequena (menos de R$ 50) não vira história', () => {
    const now = [tx({ categoryId: 'mercado', amountCents: 14000, date: '2026-11-10' })]
    const prev = [tx({ categoryId: 'mercado', amountCents: 10000, date: '2026-10-05' })]
    expect(buildStories(input({ view: view('2026-11', now), prevMonthView: view('2026-10', prev) }))).toEqual([])
  })

  it('meta de categoria passou de 80%', () => {
    const now = [tx({ categoryId: 'comer-fora', amountCents: 42500, date: '2026-11-01' })]
    const stories = buildStories(input({ today: '2026-11-02', view: view('2026-11', now) }))
    expect(stories.find((s) => s.kind === 'budget')).toMatchObject({ key: 'budget:2026-11-02:comer-fora', headline: 'Comer fora: 85% da meta', detail: 'Sobram R$ 75 de R$ 500' })
  })

  it('meta estourada', () => {
    const now = [tx({ categoryId: 'comer-fora', amountCents: 60000, date: '2026-11-01' })]
    const s = buildStories(input({ today: '2026-11-02', view: view('2026-11', now) })).find((x) => x.kind === 'budget')
    expect(s).toMatchObject({ headline: 'Comer fora passou da meta', detail: 'R$ 100 acima de R$ 500' })
  })

  it('dia 1º gera o resumo do mês anterior em 3 telas', () => {
    const prev = [tx({ kind: 'income', amountCents: 500000, date: '2026-10-05', categoryId: null }), tx({ categoryId: 'casa', amountCents: 150000, date: '2026-10-10' })]
    const s = buildStories(input({ today: '2026-11-01', prevMonthView: view('2026-10', prev) })).find((x) => x.kind === 'wrapped')
    expect(s).toMatchObject({ key: 'wrapped:2026-11-01:2026-10', headline: 'Seu outubro', action: { type: 'open-month', payload: { month: '2026-10' } } })
    expect((s!.data.screens as unknown[]).length).toBe(3)
    expect(buildStories(input({ today: '2026-11-02', prevMonthView: view('2026-10', prev) })).some((x) => x.kind === 'wrapped')).toBe(false)
  })

  it('sequência de dias lançando (a partir de 2)', () => {
    expect(buildStories(input({ streakDays: 1 }))).toEqual([])
    expect(buildStories(input({ streakDays: 7 }))[0]).toMatchObject({ key: 'streak:2026-11-19', kind: 'streak', headline: '7 dias seguidos lançando' })
  })

  it('lançamentos sem categoria geram "Para revisar" com escolha de categoria', () => {
    const a = tx({ title: 'Coisa', amountCents: 4500, date: '2026-11-10', categoryId: null })
    const b = tx({ title: 'Outra', amountCents: 1000, date: '2026-11-12', categoryId: null })
    const s = buildStories(input({ view: view('2026-11', [a, b, tx({ amountCents: 9, date: '2026-12-01', categoryId: null, projected: true })]) }))[0]
    expect(s).toMatchObject({
      key: 'review:2026-11-19',
      kind: 'review',
      headline: '2 lançamentos para revisar',
      action: { label: 'Escolher categoria', type: 'set-category', payload: { transactionIds: [a.id, b.id] } },
    })
  })

  it('no máximo 5, na ordem de prioridade, com cor rotativa', () => {
    const pend = [1, 2, 3].map((i) => tx({ title: `Conta ${i}`, amountCents: 1000, date: '2026-11-20', status: 'pending' }))
    const st: Statement = { paymentMethodId: 'nubank', month: '2026-12', closingDate: '2026-11-21', dueDate: '2026-12-05', totalCents: 1000, status: 'open', paidAt: null, paidCents: null }
    const y = [tx({ amountCents: 2000, date: '2026-11-18' })]
    const stories = buildStories(input({ view: view('2026-11', [...pend, tx({ amountCents: 5, date: '2026-11-02', categoryId: null })], [st]), yesterdayTxs: y, streakDays: 4 }))
    expect(stories).toHaveLength(5)
    expect(stories.map((s) => s.kind)).toEqual(['due', 'due', 'due', 'statement', 'yesterday'])
    expect(stories.map((s) => s.colorIndex)).toEqual([0, 1, 2, 3, 4])
  })

  it('seen reflete seenKeys', () => {
    const stories = buildStories(input({ streakDays: 3, yesterdayTxs: [tx({ amountCents: 100, date: '2026-11-18' })], seenKeys: new Set(['streak:2026-11-19']) }))
    expect(stories.map((s) => [s.kind, s.seen])).toEqual([['yesterday', false], ['streak', true]])
  })
})
