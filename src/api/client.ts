import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'
import type {
  ApiToken,
  CategoryCreate,
  CategoryUpdate,
  DeleteResult,
  EntryBody,
  ImportBody,
  ImportResult,
  LoginBody,
  PasswordChangeBody,
  Passkey,
  PaymentMethodCreate,
  PaymentMethodUpdate,
  PushSubscriptionBody,
  RecurrenceCreate,
  RecurrenceUpdate,
  Session,
  SettingsUpdate,
  SetupBody,
  TokenCreate,
  TokenCreated,
  TransactionCreate,
  TransactionUpdate,
} from '@shared/schemas.ts'
import type {
  Category,
  EntryResult,
  Metrics,
  MonthKey,
  MonthView,
  ParserContext,
  PaymentMethod,
  Recurrence,
  Settings,
  Statement,
  Story,
  Transaction,
} from '@shared/types.ts'
import type { AssistantApplyResult, AssistantBody, AssistantResponse } from '@shared/types.ts'
import type { InstallmentCreate, InstallmentSummary, InstallmentUpdate } from './installments-types.ts'
import type { SavingsBalanceBody, SavingsBox, SavingsBoxCreate, SavingsBoxUpdate, SavingsOverview } from './savings-types.ts'

/**
 * Contrato do front com o back: um método por rota da tabela HTTP do plano.
 * Dois adaptadores: `http.ts` (produção, fetch em /api) e `mock.ts` (em
 * memória, para desenvolver telas sem banco: `npm run dev:mock`).
 * Toda falha vira `ApiError` com o status HTTP e o `error` do corpo.
 */
export interface ApiClient {
  // Setup e sessão ------------------------------------------------------
  /** GET /setup/status (público) */
  setupStatus(): Promise<{ needsSetup: boolean }>
  /** POST /setup → 204; 403 se já configurado ou token errado */
  setup(body: SetupBody): Promise<void>
  /** POST /auth/login → 204 + cookie; 401; 429 */
  login(body: LoginBody): Promise<void>
  /** POST /auth/logout → 204 */
  logout(): Promise<void>
  /** POST /auth/password → 204 (encerra as outras sessões); 403 se a senha atual estiver errada */
  changePassword(body: PasswordChangeBody): Promise<void>
  /** GET /me → { authenticated: true } ou ApiError 401 */
  me(): Promise<{ authenticated: true }>

  // Passkeys ------------------------------------------------------------
  passkeyRegisterOptions(): Promise<PublicKeyCredentialCreationOptionsJSON>
  passkeyRegisterVerify(body: { response: RegistrationResponseJSON; name?: string }): Promise<void>
  passkeyLoginOptions(): Promise<PublicKeyCredentialRequestOptionsJSON>
  passkeyLoginVerify(body: { response: AuthenticationResponseJSON }): Promise<void>
  listPasskeys(): Promise<Passkey[]>
  deletePasskey(id: string): Promise<void>
  listSessions(): Promise<Session[]>
  deleteSession(id: string): Promise<void>

  // Cadastros -----------------------------------------------------------
  listCategories(): Promise<Category[]>
  createCategory(body: CategoryCreate): Promise<Category>
  updateCategory(id: string, body: CategoryUpdate): Promise<Category>
  /** Arquiva (archived: true) se houver uso; senão apaga. */
  deleteCategory(id: string): Promise<DeleteResult>

  listPaymentMethods(): Promise<PaymentMethod[]>
  createPaymentMethod(body: PaymentMethodCreate): Promise<PaymentMethod>
  updatePaymentMethod(id: string, body: PaymentMethodUpdate): Promise<PaymentMethod>
  deletePaymentMethod(id: string): Promise<DeleteResult>

  getSettings(): Promise<Settings>
  updateSettings(body: SettingsUpdate): Promise<Settings>

  /** GET /parser-context (o `today` é calculado no cliente). */
  getParserContext(): Promise<Omit<ParserContext, 'today'>>

  // Lançamentos e transações --------------------------------------------
  /** POST /entries → 201 (ou 200 se o clientId já existia); 422 missing_amount */
  createEntry(body: EntryBody): Promise<EntryResult>
  createTransaction(body: TransactionCreate): Promise<Transaction>
  updateTransaction(id: string, body: TransactionUpdate): Promise<Transaction>
  /** Ocorrência de recorrência apagada some da API para sempre. */
  deleteTransaction(id: string): Promise<void>
  /** Apaga o plano e todas as parcelas. */
  deleteInstallmentPlan(id: string): Promise<void>
  /**
   * POST /imports → 201 { created, skipped }. Lote lido de uma fatura ou extrato; `clientId` já
   * existente é pulado (reimportar não duplica). Com cartão + `statementMonth`, tudo vai para essa fatura.
   */
  importTransactions(body: ImportBody): Promise<ImportResult>

  // Assistente (só escreve depois de o dono confirmar a proposta) -------
  /** POST /assistant → resposta e, se for pedido de escrita, uma proposta; `{ unavailable: true }` sem chave. 429 rate_limited. */
  askAssistant(body: AssistantBody): Promise<AssistantResponse>
  /** POST /assistant/proposals/:id/apply → resumo do que mudou. 410 expired, 409 already_applied, 404 not_found. */
  applyAssistantProposal(id: string): Promise<AssistantApplyResult>

  // Parcelamentos por tabela (só cartão de crédito) ----------------------
  /** GET /installments */
  listInstallments(): Promise<InstallmentSummary[]>
  /** POST /installments: parcelas de faturas já vencidas nascem pagas. */
  createInstallmentPlan(body: InstallmentCreate): Promise<InstallmentSummary>
  /** PATCH /installments/:id (título e categoria, vale para todas as parcelas). */
  updateInstallmentPlan(id: string, body: InstallmentUpdate): Promise<InstallmentSummary>

  // Recorrências, mês, faturas ------------------------------------------
  listRecurrences(): Promise<Recurrence[]>
  createRecurrence(body: RecurrenceCreate): Promise<Recurrence>
  updateRecurrence(id: string, body: RecurrenceUpdate): Promise<Recurrence>
  deleteRecurrence(id: string): Promise<void>

  getMonth(month: MonthKey): Promise<MonthView>
  /**
   * POST /statements/:pm/:month/pay → Statement pago. Com `amountCents` menor
   * que o total, o resto vira "Saldo da fatura" (carryover) na fatura seguinte.
   */
  payStatement(paymentMethodId: string, month: MonthKey, body?: { amountCents?: number }): Promise<Statement>
  /** POST /statements/:pm/:month/unpay → desfaz o pagamento (e o saldo criado). */
  unpayStatement(paymentMethodId: string, month: MonthKey): Promise<Statement>
  /** GET /metrics?month= → ritmo, categorias, histórico, dias e cartões. */
  getMetrics(month: MonthKey): Promise<Metrics>

  // Caixinhas (poupança manual, fora do fluxo do mês) -------------------
  getSavings(): Promise<SavingsOverview>
  createSavingsBox(body: SavingsBoxCreate): Promise<SavingsBox>
  updateSavingsBox(id: string, body: SavingsBoxUpdate): Promise<SavingsBox>
  /** DELETE arquiva a caixinha (sai do total). */
  deleteSavingsBox(id: string): Promise<void>
  /** Saldo do dia (mesmo dia substitui). */
  setSavingsBalance(id: string, body: SavingsBalanceBody): Promise<SavingsBox>

  // Histórias -----------------------------------------------------------
  getStories(): Promise<Story[]>
  markStorySeen(key: string): Promise<void>

  // Tokens, push, exportação --------------------------------------------
  listTokens(): Promise<ApiToken[]>
  /** O token em claro só aparece nesta resposta. */
  createToken(body: TokenCreate): Promise<TokenCreated>
  deleteToken(id: string): Promise<void>
  subscribePush(body: PushSubscriptionBody): Promise<void>
  unsubscribePush(endpoint: string): Promise<void>
  /** GET /export.csv */
  exportCsv(): Promise<Blob>
  /** DELETE /data → 204: apaga todos os dados; senha, passkeys, sessões e tokens ficam. */
  wipeAllData(): Promise<void>
}

/** Erro de API com status HTTP e o código do corpo (`{ error, details? }`). */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, details?: unknown) {
    super(`${status} ${code}`)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function isApiError(e: unknown, status?: number): e is ApiError {
  return e instanceof ApiError && (status === undefined || e.status === status)
}
