export type Cents = number; export type ISODate = string; export type MonthKey = string;
export type Kind = 'income' | 'expense';
export type PayKind = 'cash' | 'pix' | 'debit' | 'credit';
export interface Category { id: string; name: string; color: string; emoji: string; keywords: string[]; monthlyBudgetCents: Cents | null; archivedAt: string | null }
export interface PaymentMethod { id: string; name: string; kind: PayKind; aliases: string[]; closingDay: number | null; dueDay: number | null; limitCents: Cents | null; archivedAt: string | null }
export interface Transaction { id: string; clientId: string | null; title: string; amountCents: Cents; kind: Kind; date: ISODate; categoryId: string | null; paymentMethodId: string | null; status: 'paid' | 'pending'; note: string | null; installmentPlanId: string | null; installmentNumber: number | null; installmentCount: number | null; recurrenceId: string | null; recurrenceMonth: MonthKey | null; statementMonth: MonthKey | null; projected?: true; /** Ajuste de fatura feito pelo assistente (despesa soma, receita reduz a fatura). */ adjustment?: true; /** Saldo de fatura paga em parte: já contou na competência, não entra em "livres". */ carryover?: true; createdAt: string }
export interface Recurrence { id: string; title: string; amountCents: Cents; kind: Kind; categoryId: string | null; paymentMethodId: string | null; dayOfMonth: number; startsOn: ISODate; endsOn: ISODate | null; active: boolean }
export interface Statement { paymentMethodId: string; month: MonthKey; closingDate: ISODate; dueDate: ISODate; totalCents: Cents; status: 'open' | 'closed' | 'paid'; paidAt: string | null; paidCents: Cents | null }
export interface MonthTotals { incomeCents: Cents; expenseCents: Cents; freeCents: Cents; byCategory: { categoryId: string | null; spentCents: Cents; budgetCents: Cents | null }[] }
export interface MonthView { month: MonthKey; totals: MonthTotals; transactions: Transaction[]; statements: Statement[]; recurrences: Recurrence[] }
export interface Settings { defaultPaymentMethodId: string | null; defaultCreditCardId: string | null; theme: 'leite' | 'pimenta' | 'neon86' | 'system'; reminderEnabled: boolean; reminderTime: string }
export type ParserMemory = Record<string, Record<string, number>>; // token -> categoryId -> hits
export interface ParserContext { today: ISODate; categories: Category[]; paymentMethods: PaymentMethod[]; memory: ParserMemory; defaults: { paymentMethodId: string | null; creditCardId: string | null } }
export interface ParsedEntry { amountCents: Cents | null; kind: Kind; date: ISODate; title: string; categoryId: string | null; suggestions: string[]; confidence: 'high' | 'low' | 'none'; paymentMethodId: string | null; installments: { count: number; mode: 'total' | 'each' } | null }
export interface EntryOverrides { categoryId?: string | null; paymentMethodId?: string | null; date?: ISODate; amountCents?: Cents; kind?: Kind; title?: string; installments?: { count: number; mode: 'total' | 'each' } | null }
export interface EntryResult { transactions: Transaction[]; parsed: ParsedEntry; feedback: { categoryId: string | null; remainingBudgetCents: Cents | null; freeCents: Cents } }
export type StoryKind = 'due' | 'statement' | 'yesterday' | 'category-shift' | 'budget' | 'wrapped' | 'streak' | 'review';
export interface Story { key: string; kind: StoryKind; colorIndex: 0 | 1 | 2 | 3 | 4; headline: string; detail: string | null; data: Record<string, unknown>; action: { label: string; type: 'mark-paid' | 'set-category' | 'open-month'; payload: Record<string, unknown> } | null; seen: boolean }
export interface CardMetrics { paymentMethodId: string; currentStatement: Statement | null; upcoming: { month: MonthKey; totalCents: Cents }[]; remainingCents: Cents; endsMonth: MonthKey | null }
export interface Metrics { pace: { day: number; currentCents: Cents; previousCents: Cents | null }[]; byCategory: MonthTotals['byCategory']; history: { month: MonthKey; incomeCents: Cents; expenseCents: Cents; freeCents: Cents }[]; daily: { date: ISODate; expenseCents: Cents }[]; cards: CardMetrics[] }
/** Caixinha de poupança: saldo informado à mão, fora do fluxo do mês (não entra em livres, totais nem métricas). */
export interface SavingsBox { id: string; name: string; emoji: string; goalCents: Cents | null; balanceCents: Cents; updatedOn: ISODate | null; archivedAt: string | null }
export interface SavingsOverview { totalCents: Cents; boxes: SavingsBox[]; history: { date: ISODate; totalCents: Cents }[] }
/** Plano de parcelamento no cartão. `firstDate` = data da 1ª parcela (no cadastro por tabela, dia 1 do mês da compra). */
export interface InstallmentPlan { id: string; title: string; totalCents: Cents; count: number; firstDate: ISODate; categoryId: string | null; paymentMethodId: string | null }
/** Uma parcela do plano, em ordem de `number`. */
export interface InstallmentItem { transactionId: string; number: number; date: ISODate; statementMonth: MonthKey | null; amountCents: Cents; status: 'paid' | 'pending' }
/** Item de GET /installments. Meses = meses das parcelas (competência), não da fatura. */
export interface InstallmentSummary { plan: InstallmentPlan; paidCount: number; totalCount: number; remainingCents: Cents; firstMonth: MonthKey; lastMonth: MonthKey; paymentMethodId: string | null; items: InstallmentItem[] }
export type { AssistantAction, AssistantActionType, AssistantBody, AssistantProposal, AssistantResponse, AssistantApplyResult } from './schemas.ts'
