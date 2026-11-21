import { addDays, daysInMonth, diffDays, monthKeyOf, monthName, parseISODate, toISODate } from './dates.ts'
import { formatBRL } from './money.ts'
import type { Category, ISODate, MonthView, PaymentMethod, Story, Transaction } from './types.ts'

export interface StoriesInput {
  today: ISODate
  /**
   * Mês atual. `statements` deve trazer as faturas relevantes hoje (abertas e as que vencem em breve).
   * No último dia do mês, `transactions` deve incluir também os lançamentos de amanhã (1º do mês seguinte).
   */
  view: MonthView
  prevMonthView: MonthView
  yesterdayTxs: Transaction[]
  categories: Category[]
  paymentMethods: PaymentMethod[]
  streakDays: number
  seenKeys: Set<string>
}

const MAX_STORIES = 5
const STATEMENT_SOON_DAYS = 3
const SHIFT_MIN_CENTS = 5000
const BUDGET_ALERT = 0.8

type Draft = Omit<Story, 'colorIndex' | 'seen'>

const brl = (c: number) => formatBRL(c, { hideZeroCents: true })
const inDays = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`)
const ddmm = (d: ISODate) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const isReal = (t: Transaction) => !t.projected

/**
 * Histórias do dia, por regras puras (spec 5.3), em ordem de prioridade e no máximo 5.
 * `key` é estável no dia (`<kind>:<hoje>:...`) e `colorIndex` gira 0–4 pela posição.
 */
export function buildStories(input: StoriesInput): Story[] {
  const drafts: Draft[] = [
    ...dueStories(input),
    ...statementStories(input),
    ...yesterdayStories(input),
    ...categoryShiftStories(input),
    ...budgetStories(input),
    ...wrappedStories(input),
    ...streakStories(input),
    ...reviewStories(input),
  ]
  return drafts.slice(0, MAX_STORIES).map((d, i) => ({
    ...d,
    colorIndex: (i % 5) as Story['colorIndex'],
    seen: input.seenKeys.has(d.key),
  }))
}

/** 1. Conta fixa ou parcela (fora do cartão) pendente que vence hoje ou amanhã. */
function dueStories({ today, view }: StoriesInput): Draft[] {
  const tomorrow = addDays(today, 1)
  return view.transactions
    .filter((t) => isReal(t) && t.kind === 'expense' && t.status === 'pending' && t.statementMonth === null && (t.date === today || t.date === tomorrow))
    .sort((a, b) => a.date.localeCompare(b.date) || b.amountCents - a.amountCents)
    .map((t) => ({
      key: `due:${today}:${t.id}`,
      kind: 'due',
      headline: `${t.title} vence ${t.date === today ? 'hoje' : 'amanhã'}`,
      detail: formatBRL(t.amountCents),
      data: { transactionId: t.id, amountCents: t.amountCents, date: t.date },
      action: { label: 'Marcar como paga', type: 'mark-paid', payload: { transactionId: t.id } },
    }))
}

/** 2. Fatura aberta (fecha em ≤ 3 dias, ou mostra o total atual) ou fechada que vence em ≤ 3 dias. */
function statementStories({ today, view, paymentMethods }: StoriesInput): Draft[] {
  const out: Draft[] = []
  for (const s of view.statements) {
    const card = paymentMethods.find((p) => p.id === s.paymentMethodId)?.name ?? 'cartão'
    const label = `Fatura de ${monthName(s.month)} do ${card}`
    const key = `statement:${today}:${s.paymentMethodId}:${s.month}`
    const data = { paymentMethodId: s.paymentMethodId, month: s.month, totalCents: s.totalCents, closingDate: s.closingDate, dueDate: s.dueDate }

    if (s.status === 'open') {
      const toClose = diffDays(today, s.closingDate)
      const soon = toClose >= 0 && toClose <= STATEMENT_SOON_DAYS
      if (s.totalCents === 0) continue
      out.push({
        key,
        kind: 'statement',
        headline: soon ? `${label} fecha ${inDays(toClose)}` : `${label}: ${formatBRL(s.totalCents)}`,
        detail: soon ? `${formatBRL(s.totalCents)} até agora` : `Fecha em ${ddmm(s.closingDate)}`,
        data,
        action: { label: 'Ver o mês', type: 'open-month', payload: { month: s.month } },
      })
    } else if (s.status === 'closed') {
      const toDue = diffDays(today, s.dueDate)
      if (toDue < 0 || toDue > STATEMENT_SOON_DAYS) continue
      out.push({
        key,
        kind: 'statement',
        headline: `${label} vence ${inDays(toDue)}`,
        detail: formatBRL(s.totalCents),
        data,
        action: { label: 'Marcar como paga', type: 'mark-paid', payload: { paymentMethodId: s.paymentMethodId, month: s.month } },
      })
    }
  }
  return out
}

/** 3. Ontem: total gasto e o maior item. */
function yesterdayStories({ today, yesterdayTxs }: StoriesInput): Draft[] {
  const expenses = yesterdayTxs.filter((t) => isReal(t) && t.kind === 'expense')
  if (expenses.length === 0) return []
  const total = expenses.reduce((s, t) => s + t.amountCents, 0)
  const biggest = expenses.reduce((a, b) => (b.amountCents > a.amountCents ? b : a))
  return [{
    key: `yesterday:${today}`,
    kind: 'yesterday',
    headline: `Ontem você gastou ${brl(total)}`,
    detail: `O maior foi ${biggest.title}: ${brl(biggest.amountCents)}`,
    data: { totalCents: total, count: expenses.length, biggestTransactionId: biggest.id },
    action: null,
  }]
}

/** 4. Categoria com a maior variação contra a mesma altura do mês passado (mínimo R$ 50). */
function categoryShiftStories({ today, view, prevMonthView, categories }: StoriesInput): Draft[] {
  const day = parseISODate(today).day
  const prev = parseISODate(`${prevMonthView.month}-01`)
  const prevLimit = toISODate(prev.year, prev.month, Math.min(day, daysInMonth(prev.year, prev.month)))

  const spentUntil = (txs: Transaction[], limit: ISODate) => {
    const m = new Map<string, number>()
    for (const t of txs) {
      if (!isReal(t) || t.kind !== 'expense' || t.categoryId === null || t.date > limit) continue
      m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.amountCents)
    }
    return m
  }
  const now = spentUntil(view.transactions, today)
  const before = spentUntil(prevMonthView.transactions, prevLimit)

  let best: { id: string; now: number; before: number; diff: number } | null = null
  for (const c of categories) {
    if (c.archivedAt !== null) continue
    const n = now.get(c.id) ?? 0
    const b = before.get(c.id) ?? 0
    const diff = n - b
    if (Math.abs(diff) >= SHIFT_MIN_CENTS && (!best || Math.abs(diff) > Math.abs(best.diff))) best = { id: c.id, now: n, before: b, diff }
  }
  if (!best) return []
  const name = categories.find((c) => c.id === best.id)!.name
  return [{
    key: `category-shift:${today}:${best.id}`,
    kind: 'category-shift',
    headline: `${name}: ${brl(Math.abs(best.diff))} a ${best.diff > 0 ? 'mais' : 'menos'} que em ${monthName(prevMonthView.month)}`,
    detail: `Até o dia ${day}: ${brl(best.now)} agora, ${brl(best.before)} no mês passado`,
    data: { categoryId: best.id, nowCents: best.now, beforeCents: best.before },
    action: { label: 'Ver o mês', type: 'open-month', payload: { month: view.month } },
  }]
}

/** 5. Meta de categoria passou de 80%. */
function budgetStories({ today, view, categories }: StoriesInput): Draft[] {
  return view.totals.byCategory
    .filter((r) => r.categoryId !== null && r.budgetCents !== null && r.budgetCents > 0 && r.spentCents >= r.budgetCents * BUDGET_ALERT)
    .map((r) => ({ ...r, ratio: r.spentCents / r.budgetCents! }))
    .sort((a, b) => b.ratio - a.ratio)
    .flatMap((r) => {
      const c = categories.find((x) => x.id === r.categoryId)
      if (!c || c.archivedAt !== null) return []
      const budget = r.budgetCents!
      const over = r.spentCents > budget
      return [{
        key: `budget:${today}:${c.id}`,
        kind: 'budget' as const,
        headline: over ? `${c.name} passou da meta` : `${c.name}: ${Math.floor(r.ratio * 100)}% da meta`,
        detail: over ? `${brl(r.spentCents - budget)} acima de ${brl(budget)}` : `Sobram ${brl(budget - r.spentCents)} de ${brl(budget)}`,
        data: { categoryId: c.id, spentCents: r.spentCents, budgetCents: budget },
        action: null,
      }]
    })
}

/** 6. Dia 1º: resumo do mês anterior, 3 telas em `data.screens`. */
function wrappedStories({ today, prevMonthView, categories }: StoriesInput): Draft[] {
  if (parseISODate(today).day !== 1) return []
  const { month, totals } = prevMonthView
  if (totals.incomeCents === 0 && totals.expenseCents === 0) return []
  const top = totals.byCategory.find((r) => r.spentCents > 0)
  const topName = top ? (top.categoryId === null ? 'Sem categoria' : (categories.find((c) => c.id === top.categoryId)?.name ?? 'Sem categoria')) : null
  const screens = [
    { headline: `Entrou ${brl(totals.incomeCents)}`, detail: `Saiu ${brl(totals.expenseCents)}` },
    {
      headline: topName ? `Onde mais foi: ${topName}` : 'Nenhum gasto',
      detail: top ? brl(top.spentCents) : null,
    },
    {
      headline: totals.freeCents >= 0 ? `Sobrou ${brl(totals.freeCents)}` : `Faltou ${brl(-totals.freeCents)}`,
      detail: null,
    },
  ]
  return [{
    key: `wrapped:${today}:${month}`,
    kind: 'wrapped',
    headline: `Seu ${monthName(month)}`,
    detail: null,
    data: { month, screens, incomeCents: totals.incomeCents, expenseCents: totals.expenseCents, freeCents: totals.freeCents },
    action: { label: 'Ver o mês', type: 'open-month', payload: { month } },
  }]
}

/** 7. Sequência de dias seguidos com pelo menos um lançamento (a partir de 2). */
function streakStories({ today, streakDays }: StoriesInput): Draft[] {
  if (streakDays < 2) return []
  return [{
    key: `streak:${today}`,
    kind: 'streak',
    headline: `${streakDays} dias seguidos lançando`,
    detail: null,
    data: { days: streakDays },
    action: null,
  }]
}

/** 8. Lançamentos sem categoria do mês, com escolha rápida de categoria. */
function reviewStories({ today, view }: StoriesInput): Draft[] {
  const items = view.transactions.filter((t) => isReal(t) && t.categoryId === null && !t.carryover && monthKeyOf(t.date) === view.month)
  if (items.length === 0) return []
  const n = items.length
  return [{
    key: `review:${today}`,
    kind: 'review',
    headline: `${n} ${n === 1 ? 'lançamento' : 'lançamentos'} para revisar`,
    detail: null,
    data: { transactions: items.map((t) => ({ id: t.id, title: t.title, amountCents: t.amountCents, date: t.date, kind: t.kind })) },
    action: { label: 'Escolher categoria', type: 'set-category', payload: { transactionIds: items.map((t) => t.id) } },
  }]
}
