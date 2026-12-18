import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { monthKeyOf } from '@shared/dates.ts'
import { computeMonthTotals } from '@shared/month.ts'
import type {
  CategoryCreate,
  CategoryUpdate,
  EntryBody,
  ImportBody,
  PaymentMethodCreate,
  PaymentMethodUpdate,
  RecurrenceCreate,
  RecurrenceUpdate,
  SettingsUpdate,
  TokenCreate,
  TransactionCreate,
  TransactionUpdate,
} from '@shared/schemas.ts'
import type { AssistantBody, Category, MonthKey, MonthView, ParsedEntry, ParserContext, Transaction } from '@shared/types.ts'
import { useToday } from '@/lib/clock.ts'
import { useApi } from './api-context.ts'
import { isApiError } from './client.ts'
import { clearQueue } from './offline-queue.ts'
import type { InstallmentCreate, InstallmentUpdate } from './installments-types.ts'
import type { SavingsBalanceBody, SavingsBoxCreate, SavingsBoxUpdate, SavingsOverview } from './savings-types.ts'

/** Chaves de cache. Tudo que muda dinheiro invalida `month` e `stories`. */
export const qk = {
  me: ['me'] as const,
  setupStatus: ['setup-status'] as const,
  categories: ['categories'] as const,
  paymentMethods: ['payment-methods'] as const,
  settings: ['settings'] as const,
  parserContext: ['parser-context'] as const,
  months: ['month'] as const,
  month: (m: MonthKey) => ['month', m] as const,
  metricsAll: ['metrics'] as const,
  savings: ['savings'] as const,
  installments: ['installments'] as const,
  metrics: (m: MonthKey) => ['metrics', m] as const,
  stories: ['stories'] as const,
  recurrences: ['recurrences'] as const,
  tokens: ['tokens'] as const,
  passkeys: ['passkeys'] as const,
  sessions: ['sessions'] as const,
}

function invalidateMoney(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: qk.months }),
    qc.invalidateQueries({ queryKey: qk.stories }),
    qc.invalidateQueries({ queryKey: ['metrics'] }),
    qc.invalidateQueries({ queryKey: qk.installments }),
  ])
}

// Sessão ------------------------------------------------------------------

/** `data === true` com sessão válida, `false` com 401. Outros erros propagam. */
export function useSession() {
  const api = useApi()
  return useQuery({
    queryKey: qk.me,
    queryFn: async () => {
      try {
        await api.me()
        return true
      } catch (e) {
        if (isApiError(e, 401)) return false
        throw e
      }
    },
    staleTime: 5 * 60_000,
  })
}

export function useSetupStatus() {
  const api = useApi()
  return useQuery({ queryKey: qk.setupStatus, queryFn: () => api.setupStatus() })
}

export function useLogin() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (password: string) => api.login({ password }),
    onSuccess: () => qc.setQueryData(qk.me, true),
  })
}

export function useLogout() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.logout(),
    onSettled: () => {
      // Marca a sessão como encerrada (a casca leva para /entrar) e descarta os dados do usuário.
      // Não usa qc.clear(): ele desligaria o observador da sessão na casca.
      qc.setQueryData(qk.me, false)
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== qk.me[0] })
    },
  })
}

// Cadastros ---------------------------------------------------------------

export function useCategories() {
  const api = useApi()
  return useQuery({ queryKey: qk.categories, queryFn: () => api.listCategories() })
}

export function usePaymentMethods() {
  const api = useApi()
  return useQuery({ queryKey: qk.paymentMethods, queryFn: () => api.listPaymentMethods() })
}

function useCatalogInvalidation() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.categories }),
      qc.invalidateQueries({ queryKey: qk.paymentMethods }),
      qc.invalidateQueries({ queryKey: qk.parserContext }),
      invalidateMoney(qc),
    ])
}

export function useCreateCategory() {
  const api = useApi()
  const invalidate = useCatalogInvalidation()
  return useMutation({ mutationFn: (b: CategoryCreate) => api.createCategory(b), onSettled: invalidate })
}
export function useUpdateCategory() {
  const api = useApi()
  const invalidate = useCatalogInvalidation()
  return useMutation({ mutationFn: ({ id, ...b }: CategoryUpdate & { id: string }) => api.updateCategory(id, b), onSettled: invalidate })
}
export function useDeleteCategory() {
  const api = useApi()
  const invalidate = useCatalogInvalidation()
  return useMutation({ mutationFn: (id: string) => api.deleteCategory(id), onSettled: invalidate })
}
export function useCreatePaymentMethod() {
  const api = useApi()
  const invalidate = useCatalogInvalidation()
  return useMutation({ mutationFn: (b: PaymentMethodCreate) => api.createPaymentMethod(b), onSettled: invalidate })
}
export function useUpdatePaymentMethod() {
  const api = useApi()
  const invalidate = useCatalogInvalidation()
  return useMutation({
    mutationFn: ({ id, ...b }: PaymentMethodUpdate & { id: string }) => api.updatePaymentMethod(id, b),
    onSettled: invalidate,
  })
}
export function useDeletePaymentMethod() {
  const api = useApi()
  const invalidate = useCatalogInvalidation()
  return useMutation({ mutationFn: (id: string) => api.deletePaymentMethod(id), onSettled: invalidate })
}

export function useSettings() {
  const api = useApi()
  return useQuery({ queryKey: qk.settings, queryFn: () => api.getSettings() })
}

export function useUpdateSettings() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: SettingsUpdate) => api.updateSettings(b),
    onSuccess: (s) => {
      qc.setQueryData(qk.settings, s)
      return qc.invalidateQueries({ queryKey: qk.parserContext })
    },
  })
}

/** Contexto do leitor com o `today` de São Paulo, para a prévia ao vivo. */
export function useParserContext() {
  const api = useApi()
  const today = useToday()
  return useQuery({
    queryKey: qk.parserContext,
    queryFn: () => api.getParserContext(),
    select: (ctx): ParserContext => ({ ...ctx, today }),
    staleTime: 60_000,
  })
}

// Mês e histórias ---------------------------------------------------------

export function useMonth(month: MonthKey) {
  const api = useApi()
  return useQuery({ queryKey: qk.month(month), queryFn: () => api.getMonth(month) })
}

export function useStories() {
  const api = useApi()
  return useQuery({ queryKey: qk.stories, queryFn: () => api.getStories() })
}

export function useMarkStorySeen() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (key: string) => api.markStorySeen(key),
    onMutate: (key) => {
      qc.setQueryData(qk.stories, (old: Awaited<ReturnType<typeof api.getStories>> | undefined) =>
        old?.map((s) => (s.key === key ? { ...s, seen: true } : s)),
      )
    },
  })
}

// Lançamentos -------------------------------------------------------------

export interface CreateEntryVars extends EntryBody {
  /** Prévia do leitor no cliente, usada para a inserção otimista. */
  parsed?: ParsedEntry
}

/** Transação provisória mostrada antes da resposta do servidor. */
export function optimisticTransaction(vars: CreateEntryVars, categories: Category[]): Transaction | null {
  const p = vars.parsed
  if (!p || p.amountCents === null) return null
  const o = vars.overrides ?? {}
  const categoryId = o.categoryId !== undefined ? o.categoryId : p.categoryId
  const installments = o.installments !== undefined ? o.installments : p.installments
  const amount = o.amountCents ?? p.amountCents
  const count = installments?.count ?? null
  const first = installments ? (installments.mode === 'each' ? amount : Math.ceil(amount / installments.count)) : amount
  const title = o.title ?? (p.title || categories.find((c) => c.id === categoryId)?.name || 'Lançamento')
  return {
    id: `optimistic:${vars.clientId}`,
    clientId: vars.clientId,
    title,
    amountCents: first,
    kind: o.kind ?? p.kind,
    date: o.date ?? p.date,
    categoryId,
    paymentMethodId: o.paymentMethodId !== undefined ? o.paymentMethodId : p.paymentMethodId,
    status: 'pending',
    note: null,
    installmentPlanId: null,
    installmentNumber: count ? 1 : null,
    installmentCount: count,
    recurrenceId: null,
    recurrenceMonth: null,
    statementMonth: null,
    createdAt: new Date().toISOString(),
  }
}

/**
 * Lança texto livre. Otimista: o item entra no mês na hora e sai se o
 * servidor recusar. Idempotente pelo `clientId` (reenvio não duplica).
 */
export function useCreateEntry() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: CreateEntryVars) =>
      api.createEntry({ text: vars.text, clientId: vars.clientId, ...(vars.overrides ? { overrides: vars.overrides } : {}) }),
    onMutate: async (vars) => {
      const categories = qc.getQueryData<Category[]>(qk.categories) ?? qc.getQueryData<ParserContext>(qk.parserContext)?.categories ?? []
      const tx = optimisticTransaction(vars, categories)
      if (!tx) return { month: null }
      const month = monthKeyOf(tx.date)
      await qc.cancelQueries({ queryKey: qk.month(month) })
      const previous = qc.getQueryData<MonthView>(qk.month(month))
      if (previous) {
        const transactions = [...previous.transactions, tx]
        qc.setQueryData<MonthView>(qk.month(month), {
          ...previous,
          transactions,
          totals: computeMonthTotals(month, transactions, categories),
        })
      }
      return { month }
    },
    onError: (_e, vars, ctx) => {
      // Remove só o otimista deste envio: outros lançamentos em voo continuam na lista.
      if (!ctx?.month) return
      const view = qc.getQueryData<MonthView>(qk.month(ctx.month))
      if (!view) return
      const categories = qc.getQueryData<Category[]>(qk.categories) ?? qc.getQueryData<ParserContext>(qk.parserContext)?.categories ?? []
      const transactions = view.transactions.filter((t) => t.id !== `optimistic:${vars.clientId}`)
      qc.setQueryData<MonthView>(qk.month(ctx.month), { ...view, transactions, totals: computeMonthTotals(ctx.month, transactions, categories) })
    },
    onSettled: () =>
      Promise.all([invalidateMoney(qc), qc.invalidateQueries({ queryKey: qk.parserContext })]),
  })
}

export function useCreateTransaction() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: TransactionCreate) => api.createTransaction(b), onSettled: () => invalidateMoney(qc) })
}

/** Importa um lote (fatura/extrato). Invalida tudo que mostra dinheiro e a memória do leitor. */
export function useImportTransactions() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: ImportBody) => api.importTransactions(b),
    onSettled: () => Promise.all([invalidateMoney(qc), qc.invalidateQueries({ queryKey: qk.parserContext })]),
  })
}

export function useUpdateTransaction() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...b }: TransactionUpdate & { id: string }) => api.updateTransaction(id, b),
    onSettled: () => invalidateMoney(qc),
  })
}

/** Apaga (Desfazer usa este). Remove do cache na hora. */
export function useDeleteTransaction() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.deleteTransaction(id),
    onMutate: (id) => {
      for (const [key, view] of qc.getQueriesData<MonthView>({ queryKey: qk.months })) {
        if (!view?.transactions.some((t) => t.id === id)) continue
        const categories = qc.getQueryData<Category[]>(qk.categories) ?? []
        const transactions = view.transactions.filter((t) => t.id !== id)
        qc.setQueryData<MonthView>(key, { ...view, transactions, totals: computeMonthTotals(view.month, transactions, categories) })
      }
    },
    onSettled: () => invalidateMoney(qc),
  })
}

export function useDeleteInstallmentPlan() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => api.deleteInstallmentPlan(id), onSettled: () => invalidateMoney(qc) })
}

/** Paga a fatura (total, ou `amountCents` para pagar parte e levar o saldo para a seguinte). */
export function usePayStatement() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ paymentMethodId, month, amountCents }: { paymentMethodId: string; month: MonthKey; amountCents?: number }) =>
      api.payStatement(paymentMethodId, month, amountCents ? { amountCents } : undefined),
    onSettled: () => Promise.all([invalidateMoney(qc), qc.invalidateQueries({ queryKey: qk.metricsAll })]),
  })
}

/** Desfaz o pagamento de fatura (POST .../unpay): volta as compras e apaga o saldo criado. */
export function useUnpayStatement() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ paymentMethodId, month }: { paymentMethodId: string; month: MonthKey }) => api.unpayStatement(paymentMethodId, month),
    onSettled: () => Promise.all([invalidateMoney(qc), qc.invalidateQueries({ queryKey: qk.metricsAll })]),
  })
}

export function useMetrics(month: MonthKey) {
  const api = useApi()
  return useQuery({ queryKey: qk.metrics(month), queryFn: () => api.getMetrics(month) })
}

// Assistente --------------------------------------------------------------

export function useAskAssistant() {
  const api = useApi()
  return useMutation({ mutationFn: (b: AssistantBody) => api.askAssistant(b) })
}

/** Aplicar uma proposta pode mexer em qualquer coisa (lançamentos, faturas, cadastros, caixinhas): recarrega tudo. */
export function useApplyProposal() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => api.applyAssistantProposal(id), onSettled: () => qc.invalidateQueries() })
}

// Parcelamentos -----------------------------------------------------------

export function useInstallments() {
  const api = useApi()
  return useQuery({ queryKey: qk.installments, queryFn: () => api.listInstallments() })
}

/** Criar e editar mexem nas faturas e no mês: invalida o dinheiro todo (inclui a lista). */
export function useCreateInstallmentPlan() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: InstallmentCreate) => api.createInstallmentPlan(b), onSettled: () => invalidateMoney(qc) })
}

export function useUpdateInstallmentPlan() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...b }: InstallmentUpdate & { id: string }) => api.updateInstallmentPlan(id, b),
    onSettled: () => invalidateMoney(qc),
  })
}

// Caixinhas -------------------------------------------------------------

export function useSavings() {
  const api = useApi()
  return useQuery({ queryKey: qk.savings, queryFn: () => api.getSavings() })
}

function useSavingsMutation<V>(fn: (api: ReturnType<typeof useApi>, v: V) => Promise<unknown>) {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (v: V) => fn(api, v), onSettled: () => qc.invalidateQueries({ queryKey: qk.savings }) })
}

export const useCreateSavingsBox = () => useSavingsMutation((api, b: SavingsBoxCreate) => api.createSavingsBox(b))
export const useUpdateSavingsBox = () =>
  useSavingsMutation((api, { id, ...b }: SavingsBoxUpdate & { id: string }) => api.updateSavingsBox(id, b))
export const useArchiveSavingsBox = () => useSavingsMutation((api, id: string) => api.deleteSavingsBox(id))

/** Atualiza o saldo de hoje. Otimista: o total e a caixinha mudam na hora. */
export function useSetSavingsBalance() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...b }: SavingsBalanceBody & { id: string }) => api.setSavingsBalance(id, b),
    onMutate: async ({ id, balanceCents }) => {
      await qc.cancelQueries({ queryKey: qk.savings })
      const prev = qc.getQueryData<SavingsOverview>(qk.savings)
      if (prev) {
        const boxes = prev.boxes.map((b) => (b.id === id ? { ...b, balanceCents } : b))
        const totalCents = boxes.filter((b) => !b.archivedAt).reduce((s, b) => s + b.balanceCents, 0)
        qc.setQueryData<SavingsOverview>(qk.savings, { ...prev, boxes, totalCents })
      }
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.savings, ctx.prev)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.savings }),
  })
}

// Recorrências ------------------------------------------------------------

export function useRecurrences() {
  const api = useApi()
  return useQuery({ queryKey: qk.recurrences, queryFn: () => api.listRecurrences() })
}

function useRecurrenceInvalidation() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: qk.recurrences }), invalidateMoney(qc)])
}

export function useCreateRecurrence() {
  const api = useApi()
  const invalidate = useRecurrenceInvalidation()
  return useMutation({ mutationFn: (b: RecurrenceCreate) => api.createRecurrence(b), onSettled: invalidate })
}
export function useUpdateRecurrence() {
  const api = useApi()
  const invalidate = useRecurrenceInvalidation()
  return useMutation({
    mutationFn: ({ id, ...b }: RecurrenceUpdate & { id: string }) => api.updateRecurrence(id, b),
    onSettled: invalidate,
  })
}
export function useDeleteRecurrence() {
  const api = useApi()
  const invalidate = useRecurrenceInvalidation()
  return useMutation({ mutationFn: (id: string) => api.deleteRecurrence(id), onSettled: invalidate })
}

// Segurança e integrações -------------------------------------------------

export function useTokens() {
  const api = useApi()
  return useQuery({ queryKey: qk.tokens, queryFn: () => api.listTokens() })
}
export function useCreateToken() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (b: TokenCreate) => api.createToken(b), onSettled: () => qc.invalidateQueries({ queryKey: qk.tokens }) })
}
export function useDeleteToken() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => api.deleteToken(id), onSettled: () => qc.invalidateQueries({ queryKey: qk.tokens }) })
}

export function usePasskeys() {
  const api = useApi()
  return useQuery({ queryKey: qk.passkeys, queryFn: () => api.listPasskeys() })
}
export function useDeletePasskey() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => api.deletePasskey(id), onSettled: () => qc.invalidateQueries({ queryKey: qk.passkeys }) })
}

export function useSessions() {
  const api = useApi()
  return useQuery({ queryKey: qk.sessions, queryFn: () => api.listSessions() })
}
export function useDeleteSession() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => api.deleteSession(id), onSettled: () => qc.invalidateQueries({ queryKey: qk.sessions }) })
}

/** Apagar tudo: limpa os dados no servidor e a fila offline; refaz tudo menos sessão e login. */
const LOGIN_KEYS: readonly string[] = [qk.me[0], qk.setupStatus[0], qk.tokens[0], qk.passkeys[0], qk.sessions[0]]
export function useWipeAllData() {
  const api = useApi()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.wipeAllData(),
    onSuccess: () => {
      clearQueue()
      return qc.resetQueries({ predicate: (q) => !LOGIN_KEYS.includes(String(q.queryKey[0])) })
    },
  })
}
