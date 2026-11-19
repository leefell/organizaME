import { addMonthsToKey, monthKeyOf } from '@shared/dates.ts'
import { splitInstallments } from '@shared/installments.ts'
import { learn } from '@shared/parser/index.ts'
import { statementFor } from '@shared/statement.ts'
import type {
  Category,
  ISODate,
  Kind,
  MonthKey,
  ParserMemory,
  PaymentMethod,
  Recurrence,
  Settings,
  Transaction,
} from '@shared/types.ts'

/**
 * Dados de exemplo do adaptador mock: novembro de 2026 visto no dia 19,
 * com outubro como mês anterior (para comparações e histórias).
 */
export interface InstallmentPlan {
  id: string
  title: string
  totalCents: number
  count: number
  firstDate: ISODate
  categoryId: string | null
  paymentMethodId: string | null
}

export interface MockSeed {
  /** Data "hoje" dos dados de exemplo. */
  today: ISODate
  categories: Category[]
  paymentMethods: PaymentMethod[]
  settings: Settings
  recurrences: Recurrence[]
  installmentPlans: InstallmentPlan[]
  transactions: Transaction[]
  memory: ParserMemory
  /** recurrenceId:mês de ocorrências apagadas (somem para sempre). */
  skippedOccurrences: string[]
  seenStoryKeys: string[]
}

export const SEED_TODAY: ISODate = '2026-11-19'

const categories: Category[] = [
  { id: 'mercado', name: 'Mercado', color: '#4F6B2A', emoji: '🛒', keywords: ['mercado', 'supermercado', 'feira', 'hortifruti'], monthlyBudgetCents: 120000, archivedAt: null },
  { id: 'comer-fora', name: 'Comer fora', color: '#C8431F', emoji: '🍽️', keywords: ['restaurante', 'lanche', 'ifood', 'padaria'], monthlyBudgetCents: 60000, archivedAt: null },
  { id: 'transporte', name: 'Transporte', color: '#4A4E9C', emoji: '🚌', keywords: ['uber', '99', 'onibus', 'metro', 'gasolina'], monthlyBudgetCents: 40000, archivedAt: null },
  { id: 'casa', name: 'Casa', color: '#F2A541', emoji: '🏠', keywords: ['aluguel', 'luz', 'agua', 'internet', 'condominio', 'gas'], monthlyBudgetCents: null, archivedAt: null },
  { id: 'lazer', name: 'Lazer', color: '#E86F8E', emoji: '🎬', keywords: ['cinema', 'show', 'bar', 'jogo'], monthlyBudgetCents: 30000, archivedAt: null },
  { id: 'saude', name: 'Saúde', color: '#4F6B2A', emoji: '💊', keywords: ['farmacia', 'remedio', 'academia', 'consulta'], monthlyBudgetCents: null, archivedAt: null },
  { id: 'assinaturas', name: 'Assinaturas', color: '#4A4E9C', emoji: '📺', keywords: ['netflix', 'spotify', 'assinatura'], monthlyBudgetCents: null, archivedAt: null },
  { id: 'compras', name: 'Compras', color: '#E86F8E', emoji: '🛍️', keywords: ['roupa', 'tenis', 'presente', 'tv'], monthlyBudgetCents: null, archivedAt: null },
  { id: 'trabalho', name: 'Trabalho', color: '#C8431F', emoji: '💼', keywords: ['salario', 'freela', 'pagamento'], monthlyBudgetCents: null, archivedAt: null },
]

const paymentMethods: PaymentMethod[] = [
  { id: 'pix', name: 'Pix', kind: 'pix', aliases: [], closingDay: null, dueDay: null, limitCents: null, archivedAt: null },
  { id: 'itau', name: 'Débito Itaú', kind: 'debit', aliases: ['itau', 'debito'], closingDay: null, dueDay: null, limitCents: null, archivedAt: null },
  { id: 'dinheiro', name: 'Dinheiro', kind: 'cash', aliases: ['especie'], closingDay: null, dueDay: null, limitCents: null, archivedAt: null },
  { id: 'nubank', name: 'Nubank', kind: 'credit', aliases: ['nu', 'roxinho'], closingDay: 28, dueDay: 5, limitCents: 500000, archivedAt: null },
]

const settings: Settings = {
  defaultPaymentMethodId: 'pix',
  defaultCreditCardId: 'nubank',
  theme: 'system',
  reminderEnabled: true,
  reminderTime: '20:00',
}

const recurrences: Recurrence[] = [
  { id: 'rec-salario', title: 'Salário', amountCents: 650000, kind: 'income', categoryId: 'trabalho', paymentMethodId: 'pix', dayOfMonth: 5, startsOn: '2026-10-05', endsOn: null, active: true },
  { id: 'rec-aluguel', title: 'Aluguel', amountCents: 180000, kind: 'expense', categoryId: 'casa', paymentMethodId: 'pix', dayOfMonth: 10, startsOn: '2026-10-10', endsOn: null, active: true },
  { id: 'rec-internet', title: 'Internet', amountCents: 11990, kind: 'expense', categoryId: 'casa', paymentMethodId: 'itau', dayOfMonth: 20, startsOn: '2026-10-20', endsOn: null, active: true },
  { id: 'rec-spotify', title: 'Spotify', amountCents: 2190, kind: 'expense', categoryId: 'assinaturas', paymentMethodId: 'nubank', dayOfMonth: 8, startsOn: '2026-10-08', endsOn: null, active: true },
  { id: 'rec-netflix', title: 'Netflix', amountCents: 5590, kind: 'expense', categoryId: 'assinaturas', paymentMethodId: 'nubank', dayOfMonth: 22, startsOn: '2026-10-22', endsOn: null, active: true },
]

const installmentPlans: InstallmentPlan[] = [
  { id: 'plan-tv', title: 'Tv', totalCents: 240000, count: 10, firstDate: '2026-09-14', categoryId: 'compras', paymentMethodId: 'nubank' },
  { id: 'plan-tenis', title: 'Tênis', totalCents: 40000, count: 4, firstDate: '2026-11-03', categoryId: 'compras', paymentMethodId: 'nubank' },
]

/** Lançamentos avulsos: [data, título, centavos, categoria, forma, tipo?] */
type Row = [ISODate, string, number, string | null, string, Kind?]
const rows: Row[] = [
  // outubro
  ['2026-10-02', 'Mercado', 31240, 'mercado', 'itau'],
  ['2026-10-04', 'Almoço', 3600, 'comer-fora', 'pix'],
  ['2026-10-07', 'Uber', 2280, 'transporte', 'nubank'],
  ['2026-10-11', 'Pizza', 8900, 'comer-fora', 'nubank'],
  ['2026-10-15', 'Farmácia', 4730, 'saude', 'pix'],
  ['2026-10-18', 'Cinema', 6400, 'lazer', 'nubank'],
  ['2026-10-21', 'Feira', 7800, 'mercado', 'dinheiro'],
  ['2026-10-25', 'Gasolina', 22000, 'transporte', 'nubank'],
  ['2026-10-29', 'Mercado', 28710, 'mercado', 'itau'],
  ['2026-10-30', 'Freela site', 120000, 'trabalho', 'pix', 'income'],
  // novembro
  ['2026-11-01', 'Padaria', 1850, 'comer-fora', 'dinheiro'],
  ['2026-11-02', 'Mercado', 34560, 'mercado', 'itau'],
  ['2026-11-03', 'Uber', 1920, 'transporte', 'pix'],
  ['2026-11-04', 'Almoço', 3200, 'comer-fora', 'pix'],
  ['2026-11-06', 'Academia', 9900, 'saude', 'nubank'],
  ['2026-11-07', 'Bar com a turma', 11450, 'lazer', 'nubank'],
  ['2026-11-08', 'Feira', 6300, 'mercado', 'dinheiro'],
  ['2026-11-09', 'Ifood', 5480, 'comer-fora', 'nubank'],
  ['2026-11-11', 'Gasolina', 20000, 'transporte', 'nubank'],
  ['2026-11-12', 'Almoço', 3400, 'comer-fora', 'pix'],
  ['2026-11-13', 'Remédio', 3890, 'saude', 'pix'],
  ['2026-11-14', 'Cinema', 7000, 'lazer', 'nubank'],
  ['2026-11-15', 'Presente da Ana', 15000, 'compras', 'nubank'],
  ['2026-11-16', 'Mercado', 18930, 'mercado', 'itau'],
  ['2026-11-17', 'Uber', 2650, 'transporte', 'pix'],
  ['2026-11-17', 'Freela logo', 80000, 'trabalho', 'pix', 'income'],
  ['2026-11-18', 'Almoço', 3600, 'comer-fora', 'pix'],
  ['2026-11-18', 'Mercado', 9870, 'mercado', 'itau'],
  ['2026-11-18', 'Chaveiro', 9000, null, 'pix'],
  ['2026-11-19', 'Café', 950, 'comer-fora', 'dinheiro'],
  ['2026-11-19', 'Coisa da loja', 4500, null, 'pix'],
  // vence amanhã, ainda pendente
  ['2026-11-20', 'Conta de luz', 18740, 'casa', 'pix'],
]

/** Ocorrências de recorrência já materializadas e pagas (o resto o mock materializa sozinho). */
const paidOccurrences: [string, MonthKey][] = [
  ['rec-salario', '2026-10'],
  ['rec-aluguel', '2026-10'],
  ['rec-internet', '2026-10'],
  ['rec-salario', '2026-11'],
  ['rec-aluguel', '2026-11'],
]

let counter = 0
function nextId(prefix: string) {
  counter += 1
  return `${prefix}-${String(counter).padStart(3, '0')}`
}

export function statementMonthFor(date: ISODate, pm: PaymentMethod | undefined): MonthKey | null {
  if (!pm || pm.kind !== 'credit' || pm.closingDay === null || pm.dueDay === null) return null
  return statementFor(date, pm.closingDay, pm.dueDay).month
}

/** Status inicial (spec 5.2): crédito e data futura nascem pendentes. */
export function initialStatus(kind: Kind, date: ISODate, pm: PaymentMethod | undefined, today: ISODate): 'paid' | 'pending' {
  if (date > today) return 'pending'
  if (kind === 'expense' && pm?.kind === 'credit') return 'pending'
  return 'paid'
}

/**
 * Situação de uma compra no crédito vista em `today`: faturas cujo vencimento
 * já passou foram pagas pelo dono.
 */
function creditStatus(t: { date: ISODate }, card: PaymentMethod, today: ISODate): 'paid' | 'pending' {
  if (card.closingDay === null || card.dueDay === null) return 'paid'
  return statementFor(t.date, card.closingDay, card.dueDay).dueDate < today ? 'paid' : 'pending'
}

export function createSeed(): MockSeed {
  counter = 0
  const pmById = new Map(paymentMethods.map((p) => [p.id, p]))
  const transactions: Transaction[] = []
  const today = SEED_TODAY

  function push(t: Omit<Transaction, 'id' | 'clientId' | 'createdAt' | 'note' | 'statementMonth' | 'status'> & { status?: Transaction['status'] }) {
    const pm = t.paymentMethodId ? pmById.get(t.paymentMethodId) : undefined
    const statementMonth = statementMonthFor(t.date, pm)
    let status = t.status ?? initialStatus(t.kind, t.date, pm, today)
    if (!t.status && pm?.kind === 'credit' && t.date <= today) status = creditStatus(t, pm, today)
    transactions.push({
      ...t,
      id: nextId('tx'),
      clientId: null,
      note: null,
      status,
      statementMonth,
      createdAt: `${t.date}T03:00:00.000Z`, // 00h em São Paulo: lançamentos novos do dia ficam acima
    })
  }

  for (const [date, title, amountCents, categoryId, paymentMethodId, kind = 'expense'] of rows) {
    push({ date, title, amountCents, categoryId, paymentMethodId, kind, installmentPlanId: null, installmentNumber: null, installmentCount: null, recurrenceId: null, recurrenceMonth: null })
  }

  for (const plan of installmentPlans) {
    for (const p of splitInstallments(plan.totalCents, plan.count, plan.firstDate)) {
      push({
        date: p.date,
        title: plan.title,
        amountCents: p.amountCents,
        kind: 'expense',
        categoryId: plan.categoryId,
        paymentMethodId: plan.paymentMethodId,
        installmentPlanId: plan.id,
        installmentNumber: p.number,
        installmentCount: plan.count,
        recurrenceId: null,
        recurrenceMonth: null,
      })
    }
  }

  for (const [recId, month] of paidOccurrences) {
    const r = recurrences.find((x) => x.id === recId)!
    const date = `${month}-${String(r.dayOfMonth).padStart(2, '0')}`
    push({
      date,
      title: r.title,
      amountCents: r.amountCents,
      kind: r.kind,
      categoryId: r.categoryId,
      paymentMethodId: r.paymentMethodId,
      installmentPlanId: null,
      installmentNumber: null,
      installmentCount: null,
      recurrenceId: r.id,
      recurrenceMonth: month,
      status: 'paid',
    })
  }

  // Ocorrências no crédito de outubro (Spotify, Netflix) já foram para a fatura paga de novembro.
  for (const recId of ['rec-spotify', 'rec-netflix']) {
    const r = recurrences.find((x) => x.id === recId)!
    const date = `2026-10-${String(r.dayOfMonth).padStart(2, '0')}`
    push({
      date,
      title: r.title,
      amountCents: r.amountCents,
      kind: 'expense',
      categoryId: r.categoryId,
      paymentMethodId: r.paymentMethodId,
      installmentPlanId: null,
      installmentNumber: null,
      installmentCount: null,
      recurrenceId: r.id,
      recurrenceMonth: monthKeyOf(date),
    })
  }

  let memory: ParserMemory = {}
  for (const t of transactions) if (t.categoryId) memory = learn(memory, t.title, t.categoryId)

  transactions.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)))

  return structuredClone({
    today,
    categories,
    paymentMethods,
    settings,
    recurrences,
    installmentPlans,
    transactions,
    memory,
    skippedOccurrences: [],
    seenStoryKeys: [],
  })
}

/** Mês anterior ao de hoje nos dados de exemplo. */
export const SEED_PREV_MONTH: MonthKey = addMonthsToKey(monthKeyOf(SEED_TODAY), -1)
