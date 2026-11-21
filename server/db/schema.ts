import { sql } from 'drizzle-orm'
import {
  boolean,
  jsonb,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'

// Convenções: dinheiro em centavos `integer`; datas de lançamento em `date` lidas como string
// 'YYYY-MM-DD' (sem fuso); meses (`recurrence_month`, `statement_month`) como texto 'YYYY-MM';
// instantes (`*_at`) em timestamptz.

const id = () => uuid('id').primaryKey().defaultRandom()
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const ts = (name: string) => timestamp(name, { withTimezone: true })
const day = (name: string) => date(name, { mode: 'string' })
const monthKey = (name: string) => text(name)

export const categories = pgTable(
  'categories',
  {
    id: id(),
    name: text('name').notNull(),
    color: text('color').notNull(),
    emoji: text('emoji').notNull().default(''),
    keywords: text('keywords').array().notNull().default(sql`'{}'::text[]`),
    monthlyBudgetCents: integer('monthly_budget_cents'),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
  },
  (t) => [check('categories_budget_nonneg', sql`${t.monthlyBudgetCents} is null or ${t.monthlyBudgetCents} >= 0`)],
)

export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: id(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['cash', 'pix', 'debit', 'credit'] }).notNull(),
    aliases: text('aliases').array().notNull().default(sql`'{}'::text[]`),
    closingDay: integer('closing_day'),
    dueDay: integer('due_day'),
    limitCents: integer('limit_cents'),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
  },
  (t) => [
    check('payment_methods_kind', sql`${t.kind} in ('cash','pix','debit','credit')`),
    check(
      'payment_methods_credit_days',
      sql`(${t.kind} = 'credit' and ${t.closingDay} between 1 and 31 and ${t.dueDay} between 1 and 31)
        or (${t.kind} <> 'credit' and ${t.closingDay} is null and ${t.dueDay} is null and ${t.limitCents} is null)`,
    ),
    check('payment_methods_limit_nonneg', sql`${t.limitCents} is null or ${t.limitCents} >= 0`),
  ],
)

export const installmentPlans = pgTable(
  'installment_plans',
  {
    id: id(),
    title: text('title').notNull(),
    totalCents: integer('total_cents').notNull(),
    count: integer('count').notNull(),
    firstDate: day('first_date').notNull(),
    categoryId: uuid('category_id').references(() => categories.id),
    paymentMethodId: uuid('payment_method_id').references(() => paymentMethods.id),
    createdAt: createdAt(),
  },
  (t) => [
    check('installment_plans_total_pos', sql`${t.totalCents} > 0`),
    check('installment_plans_count', sql`${t.count} >= 2`),
  ],
)

export const recurrences = pgTable(
  'recurrences',
  {
    id: id(),
    title: text('title').notNull(),
    amountCents: integer('amount_cents').notNull(),
    kind: text('kind', { enum: ['income', 'expense'] }).notNull(),
    categoryId: uuid('category_id').references(() => categories.id),
    paymentMethodId: uuid('payment_method_id').references(() => paymentMethods.id),
    dayOfMonth: integer('day_of_month').notNull(),
    startsOn: day('starts_on').notNull(),
    endsOn: day('ends_on'),
    active: boolean('active').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    check('recurrences_amount_pos', sql`${t.amountCents} > 0`),
    check('recurrences_kind', sql`${t.kind} in ('income','expense')`),
    check('recurrences_day', sql`${t.dayOfMonth} between 1 and 31`),
    check('recurrences_ends_after_start', sql`${t.endsOn} is null or ${t.endsOn} >= ${t.startsOn}`),
  ],
)

export const transactions = pgTable(
  'transactions',
  {
    id: id(),
    clientId: text('client_id').unique(),
    title: text('title').notNull(),
    amountCents: integer('amount_cents').notNull(),
    kind: text('kind', { enum: ['income', 'expense'] }).notNull(),
    date: day('date').notNull(),
    categoryId: uuid('category_id').references(() => categories.id),
    paymentMethodId: uuid('payment_method_id').references(() => paymentMethods.id),
    status: text('status', { enum: ['paid', 'pending'] }).notNull(),
    note: text('note'),
    installmentPlanId: uuid('installment_plan_id').references(() => installmentPlans.id, { onDelete: 'cascade' }),
    installmentNumber: integer('installment_number'),
    recurrenceId: uuid('recurrence_id').references(() => recurrences.id, { onDelete: 'set null' }),
    recurrenceMonth: monthKey('recurrence_month'),
    /** Ocorrência de recorrência apagada: fica só no banco para não ser recriada. Nunca sai na API. */
    skipped: boolean('skipped').notNull().default(false),
    /** Mês de vencimento da fatura ('YYYY-MM'); só compras no crédito. */
    statementMonth: monthKey('statement_month'),
    /** Saldo de fatura paga em parte: já contou na competência, não entra em "livres". */
    carryover: boolean('carryover').notNull().default(false),
    /** Ajuste de fatura (assistente): despesa soma na fatura, receita reduz. Conta nos totais do mês. */
    adjustment: boolean('adjustment').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    check('transactions_amount_pos', sql`${t.amountCents} > 0`),
    check('transactions_kind', sql`${t.kind} in ('income','expense')`),
    check('transactions_status', sql`${t.status} in ('paid','pending')`),
    check('transactions_recurrence_month', sql`${t.recurrenceMonth} is null or ${t.recurrenceMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check('transactions_statement_month', sql`${t.statementMonth} is null or ${t.statementMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    unique('transactions_recurrence_occurrence').on(t.recurrenceId, t.recurrenceMonth),
    index('transactions_date_idx').on(t.date),
    index('transactions_statement_idx').on(t.paymentMethodId, t.statementMonth),
    index('transactions_plan_idx').on(t.installmentPlanId),
  ],
)

export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    defaultPaymentMethodId: uuid('default_payment_method_id').references(() => paymentMethods.id, { onDelete: 'set null' }),
    defaultCreditCardId: uuid('default_credit_card_id').references(() => paymentMethods.id, { onDelete: 'set null' }),
    theme: text('theme', { enum: ['leite', 'pimenta', 'neon86', 'system'] }).notNull().default('leite'),
    reminderEnabled: boolean('reminder_enabled').notNull().default(false),
    reminderTime: text('reminder_time').notNull().default('20:00'),
  },
  (t) => [
    check('settings_single_row', sql`${t.id} = 1`),
    check('settings_theme', sql`${t.theme} in ('leite','pimenta','neon86','system')`),
    check('settings_reminder_time', sql`${t.reminderTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ],
)

/** Pagamento de uma fatura (cartão + mês de vencimento). Parcial cria o saldo na fatura seguinte. */
export const statementPayments = pgTable(
  'statement_payments',
  {
    paymentMethodId: uuid('payment_method_id').notNull().references(() => paymentMethods.id, { onDelete: 'cascade' }),
    month: monthKey('month').notNull(),
    paidAt: ts('paid_at').notNull(),
    paidCents: integer('paid_cents').notNull(),
    carryoverTransactionId: uuid('carryover_transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
  },
  (t) => [primaryKey({ columns: [t.paymentMethodId, t.month] }), check('statement_payments_paid_nonneg', sql`${t.paidCents} >= 0`)],
)

/** Caixinhas de poupança (saldo manual, fora do fluxo do mês). */
export const savingsBoxes = pgTable(
  'savings_boxes',
  {
    id: id(),
    name: text('name').notNull(),
    emoji: text('emoji').notNull().default(''),
    goalCents: integer('goal_cents'),
    sort: integer('sort').notNull().default(0),
    archivedAt: ts('archived_at'),
    createdAt: createdAt(),
  },
  (t) => [check('savings_boxes_goal_nonneg', sql`${t.goalCents} is null or ${t.goalCents} >= 0`)],
)

/** Saldo informado de uma caixinha num dia (um por dia; o mesmo dia substitui). */
export const savingsSnapshots = pgTable(
  'savings_snapshots',
  {
    id: id(),
    boxId: uuid('box_id').notNull().references(() => savingsBoxes.id, { onDelete: 'cascade' }),
    balanceCents: integer('balance_cents').notNull(),
    recordedOn: day('recorded_on').notNull(),
    createdAt: createdAt(),
  },
  (t) => [check('savings_snapshots_balance_nonneg', sql`${t.balanceCents} >= 0`), unique('savings_snapshots_box_day').on(t.boxId, t.recordedOn)],
)

/** Proposta do assistente: ações validadas que só gravam depois de o dono confirmar (uso único, 10 min). */
export const assistantProposals = pgTable('assistant_proposals', {
  id: id(),
  actions: jsonb('actions').notNull(),
  summary: jsonb('summary').notNull(),
  expiresAt: ts('expires_at').notNull(),
  appliedAt: ts('applied_at'),
  createdAt: createdAt(),
})

export const parserMemory = pgTable(
  'parser_memory',
  {
    token: text('token').notNull(),
    categoryId: uuid('category_id').notNull().references(() => categories.id, { onDelete: 'cascade' }),
    hits: integer('hits').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.token, t.categoryId] })],
)

export const storyViews = pgTable('story_views', {
  storyKey: text('story_key').primaryKey(),
  seenAt: ts('seen_at').notNull().defaultNow(),
})

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const credentials = pgTable(
  'credentials',
  {
    id: integer('id').primaryKey().default(1),
    passwordHash: text('password_hash').notNull(),
    createdAt: createdAt(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [check('credentials_single_row', sql`${t.id} = 1`)],
)

export const passkeys = pgTable('passkeys', {
  /** Credential ID (base64url). */
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** Chave pública COSE em base64url. */
  publicKey: text('public_key').notNull(),
  counter: integer('counter').notNull().default(0),
  transports: text('transports').array().notNull().default(sql`'{}'::text[]`),
  deviceType: text('device_type'),
  backedUp: boolean('backed_up').notNull().default(false),
  createdAt: createdAt(),
  lastUsedAt: ts('last_used_at'),
})

export const webauthnChallenges = pgTable('webauthn_challenges', {
  id: id(),
  challenge: text('challenge').notNull().unique(),
  purpose: text('purpose', { enum: ['register', 'login'] }).notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: createdAt(),
})

export const sessions = pgTable('sessions', {
  id: id(),
  tokenHash: text('token_hash').notNull().unique(),
  userAgent: text('user_agent'),
  createdAt: createdAt(),
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  expiresAt: ts('expires_at').notNull(),
})

export const apiTokens = pgTable('api_tokens', {
  id: id(),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: createdAt(),
  lastUsedAt: ts('last_used_at'),
  revokedAt: ts('revoked_at'),
})

export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: ts('window_start').notNull(),
  count: integer('count').notNull().default(0),
})

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: id(),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: createdAt(),
})

/** Controle do lembrete diário: um envio por dia no máximo. */
export const reminderLog = pgTable('reminder_log', {
  day: day('day').primaryKey(),
  sentAt: ts('sent_at').notNull().defaultNow(),
})
