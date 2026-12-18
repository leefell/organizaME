import { APP_TZ, addDays, addMonthsToKey, clampDay, monthKeyOf, monthName, parseISODate, todayIn } from '@shared/dates.ts'
import { splitInstallments } from '@shared/installments.ts'
import { computeMetrics } from '@shared/metrics.ts'
import { computeMonthTotals } from '@shared/month.ts'
import { learn, parseEntry } from '@shared/parser/index.ts'
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  checkPaymentMethodDays,
  entryBodySchema,
  importBodySchema,
  installmentCreateSchema,
  installmentUpdateSchema,
  paymentMethodCreateSchema,
  paymentMethodUpdateSchema,
  recurrenceCreateSchema,
  recurrenceUpdateSchema,
  settingsUpdateSchema,
  tokenCreateSchema,
  transactionCreateSchema,
  transactionUpdateSchema,
} from '@shared/schemas.ts'
import type { z } from 'zod'
import type { ApiToken, CategoryCreate, Passkey, PaymentMethodCreate, RecurrenceCreate, SavingsBoxCreate, Session, TokenCreated } from '@shared/schemas.ts'
import { statementFor } from '@shared/statement.ts'
import { buildStories } from '@shared/stories.ts'
import type {
  AssistantAction,
  EntryResult,
  ISODate,
  Metrics,
  MonthKey,
  MonthView,
  PaymentMethod,
  Recurrence,
  Statement,
  Story,
  Transaction,
} from '@shared/types.ts'
import { ApiError, type ApiClient } from './client.ts'
import { createAssistantMock } from './assistant-mock.ts'
import { createInstallmentsMock } from './installments-mock.ts'
import { createSavingsStore } from './savings-mock.ts'
import { createSeed, initialStatus, statementMonthFor, type MockSeed } from './seed.ts'

export interface MockOptions {
  /** Relógio do mock (padrão: agora). "Hoje" é calculado em America/Sao_Paulo. */
  now?: () => Date
  /** Atraso artificial por chamada, para sentir a interface com rede (padrão 0). */
  latencyMs?: number
  /** Começa com sessão válida (padrão true). */
  authenticated?: boolean
}

/** Controles extras do mock, para testes e para simular situações no dev. */
export interface MockApi extends ApiClient {
  mock: {
    /** false faz toda rota autenticada responder 401 (Review Focus 5). */
    setAuthenticated(v: boolean): void
    /** Estado interno (somente leitura, para asserções em teste). */
    state(): Readonly<MockSeed>
  }
}

const MOCK_PASSWORD_WRONG = 'senha-errada'

/**
 * Adaptador em memória que segue o contrato HTTP do plano usando as mesmas
 * regras de shared/ (leitor, parcelas, fatura, totais). Senha: qualquer uma,
 * exceto "senha-errada" (que devolve 401).
 */
export function createMockApi(seed: MockSeed = createSeed(), opts: MockOptions = {}): MockApi {
  const db: MockSeed = structuredClone(seed)
  const now = opts.now ?? (() => new Date())
  let authenticated = opts.authenticated ?? true
  let seq = 0
  const entryResults = new Map<string, EntryResult>()
  const savings = createSavingsStore(() => todayIn(APP_TZ, now()), () => new Date(now()).toISOString())
  const payments = new Map<string, { paidAt: string; paidCents: number; wasPending: string[]; carryoverId: string | null }>()
  const tokens: (ApiToken & { token: string })[] = []
  const passkeys: Passkey[] = []
  const sessions: Session[] = [
    {
      id: 'sess-atual',
      userAgent: typeof navigator === 'undefined' ? null : navigator.userAgent,
      createdAt: '2026-11-01T12:00:00.000Z',
      lastSeenAt: new Date(now()).toISOString(),
      expiresAt: '2026-12-19T12:00:00.000Z',
      current: true,
    },
  ]

  const today = () => todayIn(APP_TZ, now())
  const currentMonth = () => monthKeyOf(today())
  const newId = (p: string) => `${p}-m${++seq}`
  const clone = <T>(v: T): T => structuredClone(v)
  const installmentStore = createInstallmentsMock({ db, today, nowIso: () => new Date(now()).toISOString(), newId })

  async function run<T>(fn: () => T, { auth = true } = {}): Promise<T> {
    if (opts.latencyMs) await new Promise((r) => setTimeout(r, opts.latencyMs))
    if (auth && !authenticated) throw new ApiError(401, 'unauthorized')
    return clone(fn())
  }

  const pm = (id: string | null) => (id ? db.paymentMethods.find((p) => p.id === id) : undefined)
  const notFound = () => new ApiError(404, 'not_found')

  // Recorrências --------------------------------------------------------

  function occurrenceDate(r: Recurrence, month: MonthKey): ISODate | null {
    const { year, month: m } = parseISODate(`${month}-01`)
    const date = clampDay(year, m, r.dayOfMonth)
    if (date < r.startsOn) return null
    if (r.endsOn && date > r.endsOn) return null
    return date
  }

  function occurrenceTx(r: Recurrence, month: MonthKey, date: ISODate): Omit<Transaction, 'id'> {
    const method = pm(r.paymentMethodId)
    return {
      clientId: null,
      title: r.title,
      amountCents: r.amountCents,
      kind: r.kind,
      date,
      categoryId: r.categoryId,
      paymentMethodId: r.paymentMethodId,
      status: 'pending',
      note: null,
      installmentPlanId: null,
      installmentNumber: null,
      installmentCount: null,
      recurrenceId: r.id,
      recurrenceMonth: month,
      statementMonth: statementMonthFor(date, method),
      createdAt: new Date(now()).toISOString(),
    }
  }

  /** Materializa, de forma idempotente, todas as ocorrências até o mês atual. */
  function materialize() {
    const limit = currentMonth()
    for (const r of db.recurrences) {
      if (!r.active) continue
      for (let m = monthKeyOf(r.startsOn); m <= limit; m = addMonthsToKey(m, 1)) {
        const key = `${r.id}:${m}`
        if (db.skippedOccurrences.includes(key)) continue
        if (db.transactions.some((t) => t.recurrenceId === r.id && t.recurrenceMonth === m)) continue
        const date = occurrenceDate(r, m)
        if (date) db.transactions.push({ id: newId('tx'), ...occurrenceTx(r, m, date) })
      }
    }
  }

  /** Projeções virtuais de um mês futuro (nada é gravado). */
  function projections(month: MonthKey): Transaction[] {
    if (month <= currentMonth()) return []
    return db.recurrences.flatMap((r) => {
      if (!r.active) return []
      const date = occurrenceDate(r, month)
      if (!date) return []
      return [{ id: `proj:${r.id}:${month}`, ...occurrenceTx(r, month, date), projected: true as const }]
    })
  }

  // Faturas -------------------------------------------------------------

  function statementDates(card: PaymentMethod, month: MonthKey) {
    for (const offset of [-1, 0]) {
      const { year, month: m } = parseISODate(`${addMonthsToKey(month, offset)}-01`)
      const s = statementFor(clampDay(year, m, card.closingDay!), card.closingDay!, card.dueDay!)
      if (s.month === month) return s
    }
    return null
  }

  function statementOf(card: PaymentMethod, month: MonthKey, pool: Transaction[]): Statement | null {
    if (card.kind !== 'credit' || card.closingDay === null || card.dueDay === null) return null
    // Despesas somam; crédito de ajuste (receita com adjustment) reduz a fatura.
    const txs = pool.filter((t) => t.paymentMethodId === card.id && t.statementMonth === month && (t.kind === 'expense' || t.adjustment))
    if (txs.length === 0) return null
    const dates = statementDates(card, month)
    if (!dates) return null
    const totalCents = txs.reduce((s, t) => s + (t.kind === 'expense' ? t.amountCents : -t.amountCents), 0)
    const status: Statement['status'] = txs.every((t) => t.status === 'paid')
      ? 'paid'
      : today() > dates.closingDate
        ? 'closed'
        : 'open'
    const payment = payments.get(`${card.id}:${month}`)
    return {
      paymentMethodId: card.id,
      month,
      closingDate: dates.closingDate,
      dueDate: dates.dueDate,
      totalCents,
      status,
      paidAt: status === 'paid' ? (payment?.paidAt ?? null) : null,
      paidCents: status === 'paid' ? (payment?.paidCents ?? null) : null,
    }
  }

  // Métricas (A9): mesmo cálculo puro do servidor (shared/metrics.ts).
  function metrics(month: MonthKey): Metrics {
    const months = [-5, -4, -3, -2, -1, 0].map((n) => addMonthsToKey(month, n))
    const views = months.map((m) => monthView(m))
    return computeMetrics({
      month,
      today: today(),
      view: views[5]!,
      prevView: views[4]!,
      history: views.map((v) => ({ month: v.month, totals: v.totals })),
      cards: db.paymentMethods.filter((c) => c.kind === 'credit'),
      creditPending: db.transactions.filter((t) => t.status === 'pending' && t.statementMonth !== null),
    })
  }

  function monthView(month: MonthKey): MonthView {
    materialize()
    // Projeções dos meses futuros até `month` contam nas faturas desse mês.
    const futurePool: Transaction[] = []
    for (let m = addMonthsToKey(currentMonth(), 1); m <= month; m = addMonthsToKey(m, 1)) futurePool.push(...projections(m))
    const pool = [...db.transactions, ...futurePool]
    const transactions = pool
      .filter((t) => monthKeyOf(t.date) === month)
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    const statements = db.paymentMethods.flatMap((card) => statementOf(card, month, pool) ?? [])
    const first = `${month}-01`
    const last = `${month}-31`
    const recurrences = db.recurrences.filter((r) => r.active && r.startsOn <= last && (!r.endsOn || r.endsOn >= first))
    return { month, totals: computeMonthTotals(month, transactions, db.categories), transactions, statements, recurrences }
  }

  // Histórias -----------------------------------------------------------

  /** Dias seguidos, até hoje (ou ontem, se hoje ainda está vazio), com lançamento feito à mão. */
  function streakDays(): number {
    const days = new Set(db.transactions.filter((t) => !t.recurrenceId && !t.installmentPlanId).map((t) => t.date))
    let d = today()
    if (!days.has(d)) d = addDays(d, -1)
    let n = 0
    while (days.has(d)) {
      n += 1
      d = addDays(d, -1)
    }
    return n
  }

  function stories(): Story[] {
    const month = currentMonth()
    const view = monthView(month)
    const next = monthView(addMonthsToKey(month, 1))
    // Faturas relevantes hoje: as do mês atual e a aberta do mês seguinte.
    const statements = [...view.statements, ...next.statements.filter((s) => s.status !== 'paid')]
    const yesterday = addDays(today(), -1)
    return buildStories({
      today: today(),
      view: { ...view, statements },
      prevMonthView: monthView(addMonthsToKey(month, -1)),
      yesterdayTxs: db.transactions.filter((t) => t.date === yesterday),
      categories: db.categories,
      paymentMethods: db.paymentMethods,
      streakDays: streakDays(),
      seenKeys: new Set(db.seenStoryKeys),
    })
  }

  // Lançamento ----------------------------------------------------------

  function parserContext() {
    return {
      categories: db.categories,
      paymentMethods: db.paymentMethods,
      memory: db.memory,
      defaults: { paymentMethodId: db.settings.defaultPaymentMethodId, creditCardId: db.settings.defaultCreditCardId },
    }
  }

  function defaultCard(): PaymentMethod | undefined {
    const active = db.paymentMethods.filter((p) => p.kind === 'credit' && !p.archivedAt)
    return pm(db.settings.defaultCreditCardId) ?? (active.length === 1 ? active[0] : undefined)
  }

  function createEntry(raw: unknown): EntryResult {
    const parsedBody = entryBodySchema.safeParse(raw)
    if (!parsedBody.success) throw new ApiError(400, 'invalid_body', parsedBody.error.issues)
    const { text, clientId, overrides: o = {} } = parsedBody.data
    const existing = entryResults.get(clientId)
    if (existing) return existing

    const parsed = parseEntry(text, { today: today(), ...parserContext() })
    const amount = o.amountCents ?? parsed.amountCents
    if (amount === null) throw new ApiError(422, 'missing_amount')

    const kind = o.kind ?? parsed.kind
    const date = o.date ?? parsed.date
    const categoryId = o.categoryId !== undefined ? o.categoryId : parsed.categoryId
    const installments = o.installments !== undefined ? o.installments : parsed.installments
    let paymentMethodId = o.paymentMethodId !== undefined ? o.paymentMethodId : parsed.paymentMethodId
    const category = db.categories.find((c) => c.id === categoryId)
    const title = o.title ?? (parsed.title || category?.name || 'Lançamento')
    const createdAt = new Date(now()).toISOString()
    const created: Transaction[] = []

    if (installments) {
      if (pm(paymentMethodId)?.kind !== 'credit') paymentMethodId = defaultCard()?.id ?? null
      const total = installments.mode === 'each' ? amount * installments.count : amount
      const planId = newId('plan')
      db.installmentPlans.push({ id: planId, title, totalCents: total, count: installments.count, firstDate: date, categoryId, paymentMethodId })
      for (const p of splitInstallments(total, installments.count, date)) {
        created.push({
          id: newId('tx'),
          clientId: p.number === 1 ? clientId : null,
          title,
          amountCents: p.amountCents,
          kind,
          date: p.date,
          categoryId,
          paymentMethodId,
          status: 'pending',
          note: null,
          installmentPlanId: planId,
          installmentNumber: p.number,
          installmentCount: installments.count,
          recurrenceId: null,
          recurrenceMonth: null,
          statementMonth: statementMonthFor(p.date, pm(paymentMethodId)),
          createdAt,
        })
      }
    } else {
      const method = pm(paymentMethodId)
      created.push({
        id: newId('tx'),
        clientId,
        title,
        amountCents: amount,
        kind,
        date,
        categoryId,
        paymentMethodId,
        status: initialStatus(kind, date, method, today()),
        note: null,
        installmentPlanId: null,
        installmentNumber: null,
        installmentCount: null,
        recurrenceId: null,
        recurrenceMonth: null,
        statementMonth: statementMonthFor(date, method),
        createdAt,
      })
    }

    db.transactions.push(...created)
    if (categoryId) db.memory = learn(db.memory, title, categoryId)

    const view = monthView(monthKeyOf(date))
    const line = view.totals.byCategory.find((c) => c.categoryId === categoryId)
    const remainingBudgetCents =
      category?.monthlyBudgetCents != null ? category.monthlyBudgetCents - (line?.spentCents ?? 0) : null
    const result: EntryResult = {
      transactions: created,
      parsed,
      feedback: { categoryId, remainingBudgetCents, freeCents: view.totals.freeCents },
    }
    entryResults.set(clientId, clone(result))
    return result
  }

  function findTx(id: string) {
    const t = db.transactions.find((x) => x.id === id)
    if (!t) throw notFound()
    return t
  }

  function isUsed(field: 'categoryId' | 'paymentMethodId', id: string) {
    return (
      db.transactions.some((t) => t[field] === id) ||
      db.recurrences.some((r) => r[field] === id) ||
      db.installmentPlans.some((p) => p[field] === id)
    )
  }

  const csvCell = (raw: string) => {
    // Neutraliza fórmulas em Excel/Planilhas: célula que começa com = + - @ vira texto.
    const v = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }

  // Assistente (F10b) -----------------------------------------------------

  /** adjust_statement: a diferença para o valor certo vira um lançamento de ajuste na fatura. */
  function adjustStatement({ paymentMethodId, month, targetCents }: { paymentMethodId: string; month: MonthKey; targetCents: number }) {
    const card = pm(paymentMethodId)
    if (!card) throw notFound()
    materialize()
    const current = statementOf(card, month, db.transactions)?.totalCents ?? 0
    const diff = targetCents - current
    if (diff === 0) return
    db.transactions.push({
      id: newId('tx'),
      clientId: null,
      title: `Ajuste da fatura de ${monthName(month)}`,
      amountCents: Math.abs(diff),
      kind: diff > 0 ? 'expense' : 'income',
      date: today(),
      categoryId: null,
      paymentMethodId: card.id,
      status: 'pending',
      note: null,
      installmentPlanId: null,
      installmentNumber: null,
      installmentCount: null,
      recurrenceId: null,
      recurrenceMonth: null,
      statementMonth: month,
      adjustment: true,
      createdAt: new Date(now()).toISOString(),
    })
  }

  async function runAction(a: AssistantAction): Promise<void> {
    switch (a.type) {
      case 'create_transaction':
        await api.createTransaction(a.args)
        return
      case 'update_transaction': {
        const { id, ...b } = a.args
        await api.updateTransaction(id, b)
        return
      }
      case 'delete_transaction':
        await api.deleteTransaction(a.args.id)
        return
      case 'set_transaction_status':
        await api.updateTransaction(a.args.id, { status: a.args.status })
        return
      case 'create_installment_plan':
        await api.createInstallmentPlan(a.args)
        return
      case 'delete_installment_plan':
        await api.deleteInstallmentPlan(a.args.id)
        return
      case 'pay_statement': {
        const { paymentMethodId, month, amountCents } = a.args
        await api.payStatement(paymentMethodId, month, amountCents === undefined ? undefined : { amountCents })
        return
      }
      case 'adjust_statement':
        await run(() => adjustStatement(a.args))
        return
      case 'upsert_category': {
        const { id, ...b } = a.args
        await (id ? api.updateCategory(id, b) : api.createCategory(b as CategoryCreate))
        return
      }
      case 'upsert_payment_method': {
        const { id, ...b } = a.args
        await (id ? api.updatePaymentMethod(id, b) : api.createPaymentMethod(b as PaymentMethodCreate))
        return
      }
      case 'upsert_recurrence': {
        const { id, ...b } = a.args
        await (id ? api.updateRecurrence(id, b) : api.createRecurrence(b as RecurrenceCreate))
        return
      }
      case 'upsert_savings_box': {
        const { id, ...b } = a.args
        await (id ? api.updateSavingsBox(id, b) : api.createSavingsBox(b as SavingsBoxCreate))
        return
      }
      case 'set_savings_balance': {
        const { boxId, ...b } = a.args
        await api.setSavingsBalance(boxId, b)
        return
      }
    }
  }

  const assistant = createAssistantMock({
    today,
    nowMs: () => new Date(now()).getTime(),
    newId,
    parserContext,
    monthView,
    statementTotal: (card, month) => monthView(month).statements.find((s) => s.paymentMethodId === card.id)?.totalCents ?? 0,
    currentStatementMonth: (card) => statementMonthFor(today(), card),
    runAction,
  })

  const api: ApiClient = {
    setupStatus: () => run(() => ({ needsSetup: false }), { auth: false }),
    setup: () => run(() => { throw new ApiError(403, 'already_configured') }, { auth: false }),
    login: ({ password }) =>
      run(() => {
        if (password === MOCK_PASSWORD_WRONG) throw new ApiError(401, 'invalid_credentials')
        authenticated = true
      }, { auth: false }),
    logout: () => run(() => { authenticated = false }, { auth: false }),
    changePassword: ({ currentPassword }) =>
      run(() => {
        if (currentPassword === MOCK_PASSWORD_WRONG) throw new ApiError(403, 'invalid_credentials')
      }),
    me: () => run(() => ({ authenticated: true as const })),

    passkeyRegisterOptions: () => run(() => { throw new ApiError(501, 'passkey_not_in_mock') }),
    passkeyRegisterVerify: () => run(() => { throw new ApiError(501, 'passkey_not_in_mock') }),
    passkeyLoginOptions: () => run(() => { throw new ApiError(501, 'passkey_not_in_mock') }, { auth: false }),
    passkeyLoginVerify: () => run(() => { throw new ApiError(501, 'passkey_not_in_mock') }, { auth: false }),
    listPasskeys: () => run(() => passkeys),
    deletePasskey: (id) =>
      run(() => {
        const i = passkeys.findIndex((p) => p.id === id)
        if (i >= 0) passkeys.splice(i, 1)
      }),
    listSessions: () => run(() => sessions),
    deleteSession: (id) =>
      run(() => {
        const i = sessions.findIndex((s) => s.id === id)
        if (i < 0) throw notFound()
        if (sessions[i]!.current) authenticated = false
        sessions.splice(i, 1)
      }),

    listCategories: () => run(() => db.categories),
    createCategory: (b) =>
      run(() => {
        const c = { id: newId('cat'), name: b.name, color: b.color, emoji: b.emoji ?? '', keywords: b.keywords ?? [], monthlyBudgetCents: b.monthlyBudgetCents ?? null, archivedAt: null }
        db.categories.push(c)
        return c
      }),
    updateCategory: (id, { archived, ...b }) =>
      run(() => {
        const c = db.categories.find((x) => x.id === id)
        if (!c) throw notFound()
        Object.assign(c, b)
        if (archived !== undefined) c.archivedAt = archived ? new Date(now()).toISOString() : null
        return c
      }),
    deleteCategory: (id) =>
      run(() => {
        const c = db.categories.find((x) => x.id === id)
        if (!c) throw notFound()
        if (isUsed('categoryId', id)) {
          c.archivedAt = new Date(now()).toISOString()
          return { archived: true }
        }
        db.categories = db.categories.filter((x) => x.id !== id)
        return { archived: false }
      }),

    listPaymentMethods: () => run(() => db.paymentMethods),
    createPaymentMethod: (b) =>
      run(() => {
        const p: PaymentMethod = { id: newId('pm'), name: b.name, kind: b.kind, aliases: b.aliases ?? [], closingDay: b.closingDay ?? null, dueDay: b.dueDay ?? null, limitCents: b.limitCents ?? null, archivedAt: null }
        db.paymentMethods.push(p)
        return p
      }),
    updatePaymentMethod: (id, { archived, ...b }) =>
      run(() => {
        const p = db.paymentMethods.find((x) => x.id === id)
        if (!p) throw notFound()
        // Regra de crédito sobre o registro mesclado, como o servidor (schemas.ts).
        const issues: unknown[] = []
        checkPaymentMethodDays({ ...p, ...b }, { addIssue: (i: unknown) => issues.push(i) } as unknown as z.RefinementCtx)
        if (issues.length) throw new ApiError(400, 'invalid_body', issues)
        Object.assign(p, b)
        if (archived !== undefined) p.archivedAt = archived ? new Date(now()).toISOString() : null
        if (b.closingDay !== undefined || b.dueDay !== undefined || b.kind !== undefined) {
          for (const t of db.transactions) if (t.paymentMethodId === id) t.statementMonth = statementMonthFor(t.date, p)
        }
        return p
      }),
    deletePaymentMethod: (id) =>
      run(() => {
        const p = db.paymentMethods.find((x) => x.id === id)
        if (!p) throw notFound()
        if (isUsed('paymentMethodId', id)) {
          p.archivedAt = new Date(now()).toISOString()
          return { archived: true }
        }
        db.paymentMethods = db.paymentMethods.filter((x) => x.id !== id)
        return { archived: false }
      }),

    getSettings: () => run(() => db.settings),
    updateSettings: (b) => run(() => Object.assign(db.settings, b)),
    getParserContext: () => run(parserContext),

    createEntry: (b) => run(() => createEntry(b)),
    createTransaction: (b) =>
      run(() => {
        const method = pm(b.paymentMethodId ?? null)
        const t: Transaction = {
          id: newId('tx'),
          clientId: b.clientId ?? null,
          title: b.title,
          amountCents: b.amountCents,
          kind: b.kind,
          date: b.date,
          categoryId: b.categoryId ?? null,
          paymentMethodId: b.paymentMethodId ?? null,
          status: b.status ?? initialStatus(b.kind, b.date, method, today()),
          note: b.note ?? null,
          installmentPlanId: null,
          installmentNumber: null,
          installmentCount: null,
          recurrenceId: null,
          recurrenceMonth: null,
          statementMonth: statementMonthFor(b.date, method),
          createdAt: new Date(now()).toISOString(),
        }
        db.transactions.push(t)
        return t
      }),
    importTransactions: (b) =>
      run(() => {
        const body = b as z.output<typeof importBodySchema>
        const method = pm(body.paymentMethodId)
        if (body.paymentMethodId && !method) throw new ApiError(422, 'unknown_payment_method')
        const isCredit = method?.kind === 'credit'
        if (body.statementMonth && !isCredit) throw new ApiError(422, 'not_credit_card')
        if (body.items.some((i) => i.categoryId && !db.categories.some((c) => c.id === i.categoryId))) throw new ApiError(422, 'unknown_category')
        let created = 0
        for (const i of body.items) {
          if (db.transactions.some((t) => t.clientId === i.clientId)) continue
          const onStatement = isCredit && (i.kind === 'expense' || i.adjustment)
          const paid = onStatement && body.statementMonth ? payments.has(`${method.id}:${body.statementMonth}`) : false
          db.transactions.push({
            id: newId('tx'),
            clientId: i.clientId,
            title: i.title,
            amountCents: i.amountCents,
            kind: i.kind,
            date: i.date,
            categoryId: i.categoryId,
            paymentMethodId: method?.id ?? null,
            status: onStatement ? (paid ? 'paid' : 'pending') : initialStatus(i.kind, i.date, method, today()),
            note: null,
            installmentPlanId: null,
            installmentNumber: null,
            installmentCount: null,
            recurrenceId: null,
            recurrenceMonth: null,
            statementMonth: onStatement ? (body.statementMonth ?? statementMonthFor(i.date, method)) : null,
            ...(onStatement && i.adjustment ? { adjustment: true as const } : {}),
            createdAt: new Date(now()).toISOString(),
          })
          if (i.categoryId) db.memory = learn(db.memory, i.title, i.categoryId)
          created++
        }
        return { created, skipped: body.items.length - created }
      }),
    updateTransaction: (id, b) =>
      run(() => {
        const t = findTx(id)
        Object.assign(t, b)
        if (b.date !== undefined || b.paymentMethodId !== undefined) t.statementMonth = statementMonthFor(t.date, pm(t.paymentMethodId))
        return t
      }),
    deleteTransaction: (id) =>
      run(() => {
        const t = findTx(id)
        if (t.recurrenceId && t.recurrenceMonth) db.skippedOccurrences.push(`${t.recurrenceId}:${t.recurrenceMonth}`)
        db.transactions = db.transactions.filter((x) => x.id !== id)
      }),
    deleteInstallmentPlan: (id) =>
      run(() => {
        if (!db.installmentPlans.some((p) => p.id === id)) throw notFound()
        db.installmentPlans = db.installmentPlans.filter((p) => p.id !== id)
        db.transactions = db.transactions.filter((t) => t.installmentPlanId !== id)
      }),

    askAssistant: (b) => run(() => assistant.respond(b)),
    applyAssistantProposal: async (id) => {
      await run(() => undefined)
      return clone(await assistant.apply(id))
    },
    listInstallments: () => run(() => installmentStore.list()),
    createInstallmentPlan: (b) => run(() => installmentStore.create(b)),
    updateInstallmentPlan: (id, b) => run(() => installmentStore.update(id, b)),

    listRecurrences: () => run(() => db.recurrences),
    createRecurrence: (b) =>
      run(() => {
        const r: Recurrence = {
          id: newId('rec'), title: b.title, amountCents: b.amountCents, kind: b.kind,
          categoryId: b.categoryId ?? null, paymentMethodId: b.paymentMethodId ?? null,
          dayOfMonth: b.dayOfMonth, startsOn: b.startsOn, endsOn: b.endsOn ?? null, active: b.active ?? true,
        }
        db.recurrences.push(r)
        return r
      }),
    updateRecurrence: (id, b) =>
      run(() => {
        const r = db.recurrences.find((x) => x.id === id)
        if (!r) throw notFound()
        const merged = { ...r, ...b }
        if (merged.endsOn && merged.endsOn < merged.startsOn) {
          throw new ApiError(400, 'invalid_body', [{ path: ['endsOn'], message: 'O fim não pode ser antes do início' }])
        }
        return Object.assign(r, b)
      }),
    deleteRecurrence: (id) =>
      run(() => {
        db.recurrences = db.recurrences.filter((r) => r.id !== id)
      }),

    getMonth: (month) => run(() => monthView(month)),
    payStatement: (paymentMethodId, month, body) =>
      run(() => {
        const card = pm(paymentMethodId)
        if (!card) throw notFound()
        materialize()
        const before = statementOf(card, month, db.transactions)
        if (!before) throw notFound()
        const key = `${paymentMethodId}:${month}`
        const txs = db.transactions.filter((t) => t.paymentMethodId === paymentMethodId && t.statementMonth === month)
        const wasPending = txs.filter((t) => t.status === 'pending').map((t) => t.id)
        for (const t of txs) t.status = 'paid'
        const paidCents = body?.amountCents && body.amountCents < before.totalCents ? body.amountCents : before.totalCents
        let carryoverId: string | null = null
        if (paidCents < before.totalCents) {
          // Pagamento parcial: o resto vira saldo na fatura seguinte (já contou na competência).
          carryoverId = newId('tx')
          db.transactions.push({
            id: carryoverId,
            clientId: null,
            title: `Saldo da fatura de ${monthName(month)}`,
            amountCents: before.totalCents - paidCents,
            kind: 'expense',
            date: before.dueDate,
            categoryId: null,
            paymentMethodId,
            status: 'pending',
            note: null,
            installmentPlanId: null,
            installmentNumber: null,
            installmentCount: null,
            recurrenceId: null,
            recurrenceMonth: null,
            statementMonth: addMonthsToKey(month, 1),
            carryover: true,
            createdAt: new Date(now()).toISOString(),
          })
        }
        payments.set(key, { paidAt: new Date(now()).toISOString(), paidCents, wasPending, carryoverId })
        return statementOf(card, month, db.transactions)!
      }),
    unpayStatement: (paymentMethodId, month) =>
      run(() => {
        const card = pm(paymentMethodId)
        if (!card) throw notFound()
        const key = `${paymentMethodId}:${month}`
        const payment = payments.get(key)
        if (payment) {
          for (const t of db.transactions) if (payment.wasPending.includes(t.id)) t.status = 'pending'
          if (payment.carryoverId) db.transactions = db.transactions.filter((t) => t.id !== payment.carryoverId)
          payments.delete(key)
        }
        const s = statementOf(card, month, db.transactions)
        if (!s) throw notFound()
        return s
      }),
    getMetrics: (month) => run(() => metrics(month)),
    getSavings: () => run(() => savings.overview()),
    createSavingsBox: (b) => run(() => savings.create(b)),
    updateSavingsBox: (id, b) => run(() => savings.update(id, b)),
    deleteSavingsBox: (id) => run(() => savings.archive(id)),
    setSavingsBalance: (id, b) => run(() => savings.setBalance(id, b)),

    getStories: () => run((): Story[] => stories()),
    markStorySeen: (key) =>
      run(() => {
        if (!db.seenStoryKeys.includes(key)) db.seenStoryKeys.push(key)
      }),

    listTokens: () =>
      run(() => tokens.map((t): ApiToken => ({ id: t.id, name: t.name, createdAt: t.createdAt, lastUsedAt: t.lastUsedAt, revokedAt: t.revokedAt }))),
    createToken: ({ name }) =>
      run((): TokenCreated => {
        const t = { id: newId('tok'), name, token: `om_mock_${seq}_${Math.random().toString(36).slice(2)}`, createdAt: new Date(now()).toISOString(), lastUsedAt: null, revokedAt: null }
        tokens.push(t)
        return { id: t.id, name: t.name, token: t.token }
      }),
    deleteToken: (id) =>
      run(() => {
        const t = tokens.find((x) => x.id === id)
        if (t) t.revokedAt = new Date(now()).toISOString()
      }),
    subscribePush: () => run(() => undefined),
    unsubscribePush: () => run(() => undefined),
    exportCsv: () =>
      run(() => {
        const name = (list: { id: string; name: string }[], id: string | null) => list.find((x) => x.id === id)?.name ?? ''
        const lines = ['data,titulo,valor,tipo,categoria,forma,status']
        for (const t of [...db.transactions].sort((a, b) => a.date.localeCompare(b.date))) {
          const valor = `${Math.floor(t.amountCents / 100)},${String(t.amountCents % 100).padStart(2, '0')}`
          lines.push([t.date, t.title, valor, t.kind, name(db.categories, t.categoryId), name(db.paymentMethods, t.paymentMethodId), t.status].map(csvCell).join(','))
        }
        return lines.join('\n')
      }).then((text) => new Blob([text], { type: 'text/csv;charset=utf-8' })),
    wipeAllData: () =>
      run(() => {
        for (const list of [db.transactions, db.installmentPlans, db.recurrences, db.paymentMethods, db.categories, db.skippedOccurrences, db.seenStoryKeys]) list.length = 0
        db.memory = {}
        db.settings.defaultPaymentMethodId = null
        db.settings.defaultCreditCardId = null
        payments.clear()
        entryResults.clear()
        savings.clear()
      }),
  }

  // Valida os corpos com os mesmos schemas do servidor: 400 { error: 'invalid_body', details }.
  const check = <S extends z.ZodType>(schema: S, body: unknown): z.output<S> => {
    const r = schema.safeParse(body)
    if (!r.success) throw new ApiError(400, 'invalid_body', r.error.issues)
    return r.data
  }
  const validators: Partial<Record<keyof ApiClient, (args: unknown[]) => unknown[]>> = {
    createCategory: ([b]) => [check(categoryCreateSchema, b)],
    updateCategory: ([id, b]) => [id, check(categoryUpdateSchema, b)],
    createPaymentMethod: ([b]) => [check(paymentMethodCreateSchema, b)],
    updatePaymentMethod: ([id, b]) => [id, check(paymentMethodUpdateSchema, b)],
    updateSettings: ([b]) => [check(settingsUpdateSchema, b)],
    createTransaction: ([b]) => [check(transactionCreateSchema, b)],
    importTransactions: ([b]) => [check(importBodySchema, b)],
    updateTransaction: ([id, b]) => [id, check(transactionUpdateSchema, b)],
    createRecurrence: ([b]) => [check(recurrenceCreateSchema, b)],
    updateRecurrence: ([id, b]) => [id, check(recurrenceUpdateSchema, b)],
    createToken: ([b]) => [check(tokenCreateSchema, b)],
    createInstallmentPlan: ([b]) => [check(installmentCreateSchema, b)],
    updateInstallmentPlan: ([id, b]) => [id, check(installmentUpdateSchema, b)],
  }
  const validated = { ...api } as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>
  for (const [name, validate] of Object.entries(validators)) {
    const original = validated[name]!
    validated[name] = (...args: unknown[]) => {
      try {
        return original(...validate(args))
      } catch (e) {
        return Promise.reject(e)
      }
    }
  }

  return {
    ...(validated as unknown as ApiClient),
    mock: {
      setAuthenticated: (v) => {
        authenticated = v
      },
      state: () => db,
    },
  }
}
