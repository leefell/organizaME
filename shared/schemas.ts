import { z } from 'zod'
import { MAX_CENTS } from './money.ts'
import type {
  Category,
  EntryOverrides,
  EntryResult,
  MonthTotals,
  MonthView,
  ParsedEntry,
  ParserContext,
  PaymentMethod,
  Recurrence,
  Settings,
  Statement,
  Story,
  Transaction,
  Metrics,
  SavingsBox,
  SavingsOverview,
  InstallmentPlan,
  InstallmentSummary,
} from './types.ts'
import { countBetweenMonths } from './installments.ts'

// ---------------------------------------------------------------------------
// Primitivos
// ---------------------------------------------------------------------------

/** Valor em centavos inteiros, sempre > 0 (transações, recorrências, parcelas). */
export const centsSchema = z.int().positive().max(MAX_CENTS)
/** Centavos inteiros >= 0 (metas, limites). */
export const centsNonNegativeSchema = z.int().nonnegative().max(MAX_CENTS)
/** Data local `YYYY-MM-DD`, sem hora e sem fuso. */
export const isoDateSchema = z.iso.date()
/** Mês `YYYY-MM`. */
export const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido (use AAAA-MM)')
/** Timestamp ISO 8601 (createdAt, archivedAt). */
export const timestampSchema = z.string()
export const idSchema = z.string().trim().min(1).max(64)
export const kindSchema = z.enum(['income', 'expense'])
export const payKindSchema = z.enum(['cash', 'pix', 'debit', 'credit'])
export const statusSchema = z.enum(['paid', 'pending'])
export const themeSchema = z.enum(['leite', 'pimenta', 'neon86', 'system'])
export const dayOfMonthSchema = z.int().min(1).max(31)
export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (use #RRGGBB)')
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido (use HH:MM)')
const titleSchema = z.string().trim().min(1).max(120)
const nameSchema = z.string().trim().min(1).max(60)
const noteSchema = z.string().trim().max(1000)
const wordListSchema = z.array(z.string().trim().min(1).max(40)).max(50)

// ---------------------------------------------------------------------------
// Entidades (saída da API). As asserções no fim garantem igualdade com types.ts.
// ---------------------------------------------------------------------------

export const categorySchema = z.object({
  id: idSchema,
  name: nameSchema,
  color: hexColorSchema,
  emoji: z.string().max(16),
  keywords: wordListSchema,
  monthlyBudgetCents: centsNonNegativeSchema.nullable(),
  archivedAt: timestampSchema.nullable(),
})

export const paymentMethodSchema = z.object({
  id: idSchema,
  name: nameSchema,
  kind: payKindSchema,
  aliases: wordListSchema,
  closingDay: dayOfMonthSchema.nullable(),
  dueDay: dayOfMonthSchema.nullable(),
  limitCents: centsNonNegativeSchema.nullable(),
  archivedAt: timestampSchema.nullable(),
})

export const transactionSchema = z.object({
  id: idSchema,
  clientId: z.string().nullable(),
  title: titleSchema,
  amountCents: centsSchema,
  kind: kindSchema,
  date: isoDateSchema,
  categoryId: idSchema.nullable(),
  paymentMethodId: idSchema.nullable(),
  status: statusSchema,
  note: z.string().nullable(),
  installmentPlanId: idSchema.nullable(),
  installmentNumber: z.int().positive().nullable(),
  installmentCount: z.int().positive().nullable(),
  recurrenceId: idSchema.nullable(),
  recurrenceMonth: monthKeySchema.nullable(),
  statementMonth: monthKeySchema.nullable(),
  projected: z.literal(true).optional(),
  adjustment: z.literal(true).optional(),
  carryover: z.literal(true).optional(),
  createdAt: timestampSchema,
})

export const recurrenceSchema = z.object({
  id: idSchema,
  title: titleSchema,
  amountCents: centsSchema,
  kind: kindSchema,
  categoryId: idSchema.nullable(),
  paymentMethodId: idSchema.nullable(),
  dayOfMonth: dayOfMonthSchema,
  startsOn: isoDateSchema,
  endsOn: isoDateSchema.nullable(),
  active: z.boolean(),
})

export const statementSchema = z.object({
  paymentMethodId: idSchema,
  month: monthKeySchema,
  closingDate: isoDateSchema,
  dueDate: isoDateSchema,
  totalCents: centsNonNegativeSchema,
  status: z.enum(['open', 'closed', 'paid']),
  paidAt: timestampSchema.nullable(),
  paidCents: centsNonNegativeSchema.nullable(),
})

export const monthTotalsSchema = z.object({
  incomeCents: centsNonNegativeSchema,
  expenseCents: centsNonNegativeSchema,
  freeCents: z.int(),
  byCategory: z.array(
    z.object({
      categoryId: idSchema.nullable(),
      spentCents: centsNonNegativeSchema,
      budgetCents: centsNonNegativeSchema.nullable(),
    }),
  ),
})

export const monthViewSchema = z.object({
  month: monthKeySchema,
  totals: monthTotalsSchema,
  transactions: z.array(transactionSchema),
  statements: z.array(statementSchema),
  recurrences: z.array(recurrenceSchema),
})

export const settingsSchema = z.object({
  defaultPaymentMethodId: idSchema.nullable(),
  defaultCreditCardId: idSchema.nullable(),
  theme: themeSchema,
  reminderEnabled: z.boolean(),
  reminderTime: timeOfDaySchema,
})

export const parserMemorySchema = z.record(z.string(), z.record(z.string(), z.int().nonnegative()))

export const parserContextSchema = z.object({
  today: isoDateSchema,
  categories: z.array(categorySchema),
  paymentMethods: z.array(paymentMethodSchema),
  memory: parserMemorySchema,
  defaults: z.object({
    paymentMethodId: idSchema.nullable(),
    creditCardId: idSchema.nullable(),
  }),
})

/** Resposta de GET /parser-context. */
export const parserContextResponseSchema = parserContextSchema.omit({ today: true })

export const parsedEntrySchema = z.object({
  amountCents: centsSchema.nullable(),
  kind: kindSchema,
  date: isoDateSchema,
  title: z.string(),
  categoryId: idSchema.nullable(),
  suggestions: z.array(idSchema),
  confidence: z.enum(['high', 'low', 'none']),
  paymentMethodId: idSchema.nullable(),
  installments: z
    .object({ count: z.int().positive(), mode: z.enum(['total', 'each']) })
    .nullable(),
})

export const entryResultSchema = z.object({
  transactions: z.array(transactionSchema),
  parsed: parsedEntrySchema,
  feedback: z.object({
    categoryId: idSchema.nullable(),
    remainingBudgetCents: z.int().nullable(),
    freeCents: z.int(),
  }),
})

export const storySchema = z.object({
  key: z.string().min(1),
  kind: z.enum(['due', 'statement', 'yesterday', 'category-shift', 'budget', 'wrapped', 'streak', 'review']),
  colorIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  headline: z.string(),
  detail: z.string().nullable(),
  data: z.record(z.string(), z.unknown()),
  action: z
    .object({
      label: z.string(),
      type: z.enum(['mark-paid', 'set-category', 'open-month']),
      payload: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  seen: z.boolean(),
})

const monthAmountsSchema = z.object({ month: monthKeySchema, totalCents: centsNonNegativeSchema })

export const cardMetricsSchema = z.object({
  paymentMethodId: idSchema,
  currentStatement: statementSchema.nullable(),
  upcoming: z.array(monthAmountsSchema),
  remainingCents: centsNonNegativeSchema,
  endsMonth: monthKeySchema.nullable(),
})

/** GET /metrics?month=YYYY-MM */
export const metricsSchema = z.object({
  pace: z.array(z.object({ day: z.int().min(1).max(31), currentCents: centsNonNegativeSchema, previousCents: centsNonNegativeSchema.nullable() })),
  byCategory: monthTotalsSchema.shape.byCategory,
  history: z.array(z.object({ month: monthKeySchema, incomeCents: centsNonNegativeSchema, expenseCents: centsNonNegativeSchema, freeCents: z.int() })),
  daily: z.array(z.object({ date: isoDateSchema, expenseCents: centsNonNegativeSchema })),
  cards: z.array(cardMetricsSchema),
})
export const metricsQuerySchema = z.object({ month: monthKeySchema })

/** POST /statements/:pm/:month/pay. Sem valor (ou valor ≥ total) paga tudo; menor cria o saldo na fatura seguinte. */
export const statementPayBodySchema = z.strictObject({ amountCents: centsSchema.optional() })

export const savingsBoxSchema = z.object({
  id: idSchema,
  name: nameSchema,
  emoji: z.string().max(16),
  goalCents: centsNonNegativeSchema.nullable(),
  balanceCents: centsNonNegativeSchema,
  updatedOn: isoDateSchema.nullable(),
  archivedAt: timestampSchema.nullable(),
})
/** GET /savings */
export const savingsOverviewSchema = z.object({
  totalCents: centsNonNegativeSchema,
  boxes: z.array(savingsBoxSchema),
  history: z.array(z.object({ date: isoDateSchema, totalCents: centsNonNegativeSchema })),
})
/** POST /savings/boxes */
export const savingsBoxCreateSchema = z.strictObject({
  name: nameSchema,
  emoji: z.string().max(16).default(''),
  goalCents: centsNonNegativeSchema.nullable().default(null),
})
/** PATCH /savings/boxes/:id (`archived: false` desarquiva; `sort` reordena). */
export const savingsBoxUpdateSchema = z.strictObject({
  name: nameSchema.optional(),
  emoji: z.string().max(16).optional(),
  goalCents: centsNonNegativeSchema.nullable().optional(),
  sort: z.int().min(0).optional(),
  archived: z.boolean().optional(),
})
/** POST /savings/boxes/:id/balance. `recordedOn` omitido = hoje; mesmo dia substitui o saldo. */
export const savingsBalanceBodySchema = z.strictObject({
  balanceCents: centsNonNegativeSchema,
  recordedOn: isoDateSchema.optional(),
})

// ---------------------------------------------------------------------------
// Parcelamentos por tabela (Fase 6)
// ---------------------------------------------------------------------------

export const installmentPlanSchema = z.object({
  id: idSchema,
  title: titleSchema,
  totalCents: centsSchema,
  count: z.int().min(2),
  firstDate: isoDateSchema,
  categoryId: idSchema.nullable(),
  paymentMethodId: idSchema.nullable(),
})
/** Item de GET /installments (e resposta de POST/PATCH /installments). */
export const installmentSummarySchema = z.object({
  plan: installmentPlanSchema,
  paidCount: z.int().nonnegative(),
  totalCount: z.int().min(2),
  remainingCents: centsNonNegativeSchema,
  firstMonth: monthKeySchema,
  lastMonth: monthKeySchema,
  paymentMethodId: idSchema.nullable(),
  items: z.array(
    z.object({
      transactionId: idSchema,
      number: z.int().positive(),
      date: isoDateSchema,
      statementMonth: monthKeySchema.nullable(),
      amountCents: centsSchema,
      status: statusSchema,
    }),
  ),
})
/**
 * POST /installments (só cartão de crédito). Exatamente um de `count` ou `lastMonth`; o total de
 * parcelas fica entre 2 e 99. Cada parcela tem data no dia 1 do seu mês (`firstMonth` = mês da compra).
 */
export const installmentCreateSchema = z
  .strictObject({
    title: titleSchema,
    paymentMethodId: idSchema,
    categoryId: idSchema.nullable().default(null),
    amountCents: centsSchema,
    amountMode: z.enum(['total', 'each']),
    firstMonth: monthKeySchema,
    count: z.int().min(2).max(99).optional(),
    lastMonth: monthKeySchema.optional(),
  })
  .superRefine((b, ctx) => {
    if ((b.count === undefined) === (b.lastMonth === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['count'], message: 'Informe o número de parcelas ou o mês da última' })
      return
    }
    if (b.lastMonth !== undefined) {
      const n = countBetweenMonths(b.firstMonth, b.lastMonth)
      if (n < 2 || n > 99) ctx.addIssue({ code: 'custom', path: ['lastMonth'], message: 'De 2 a 99 parcelas' })
    }
  })
/** PATCH /installments/:id (aplica também às parcelas). */
export const installmentUpdateSchema = z.strictObject({
  title: titleSchema.optional(),
  categoryId: idSchema.nullable().optional(),
})

export const errorSchema = z.object({ error: z.string(), details: z.unknown().optional() })

// ---------------------------------------------------------------------------
// Entradas: parâmetros de rota
// ---------------------------------------------------------------------------

export const idParamSchema = z.object({ id: idSchema })
export const monthParamSchema = z.object({ month: monthKeySchema })
export const statementPayParamSchema = z.object({ paymentMethodId: idSchema, month: monthKeySchema })
export const storyKeyParamSchema = z.object({ key: z.string().min(1).max(200) })

// ---------------------------------------------------------------------------
// Entradas: setup e auth
// ---------------------------------------------------------------------------

const passwordSchema = z.string().min(8, 'A senha precisa de pelo menos 8 caracteres').max(256)

/** POST /setup */
export const setupBodySchema = z.strictObject({
  setupToken: z.string().min(1).max(512),
  password: passwordSchema,
})
/** GET /setup/status */
export const setupStatusSchema = z.object({ needsSetup: z.boolean() })

/** POST /auth/login (só valida forma; a senha errada é 401, não 400). */
export const loginBodySchema = z.strictObject({ password: z.string().min(1).max(256) })
/** POST /auth/password (com sessão) */
export const passwordChangeBodySchema = z.strictObject({ currentPassword: z.string().min(1).max(256), newPassword: passwordSchema })
/** GET /me */
export const meSchema = z.object({ authenticated: z.literal(true) })

/** Credencial WebAuthn serializada pelo @simplewebauthn/browser (validada a fundo pela lib no servidor). */
const webAuthnCredentialSchema = z.looseObject({
  id: z.string().min(1),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  response: z.looseObject({ clientDataJSON: z.string().min(1) }),
})
/** POST /auth/passkey/register/verify */
export const passkeyRegisterVerifyBodySchema = z.strictObject({
  response: webAuthnCredentialSchema,
  name: nameSchema.optional(),
})
/** POST /auth/passkey/login/verify */
export const passkeyLoginVerifyBodySchema = z.strictObject({ response: webAuthnCredentialSchema })

/** Item de GET /auth/passkeys. */
export const passkeySchema = z.object({
  id: idSchema,
  name: z.string(),
  createdAt: timestampSchema,
  lastUsedAt: timestampSchema.nullable(),
})
/** Item de GET /auth/sessions. `current` = a sessão desta requisição. */
export const sessionSchema = z.object({
  id: idSchema,
  userAgent: z.string().nullable(),
  createdAt: timestampSchema,
  lastSeenAt: timestampSchema,
  expiresAt: timestampSchema,
  current: z.boolean(),
})

/**
 * Convenções de resposta das rotas de cadastro:
 * - POST que cria → 201 com a entidade criada; PATCH → 200 com a entidade atualizada.
 * - DELETE /categories/:id e /payment-methods/:id → 200 com `deleteResultSchema`
 *   (`archived: true` quando havia uso e o registro foi só arquivado).
 * - Os demais DELETE (transactions, installments, recurrences, tokens, passkeys, sessions,
 *   push/subscription) → 204.
 * - POST /statements/:paymentMethodId/:month/pay → 200 com o `Statement` atualizado.
 */
export const deleteResultSchema = z.object({ archived: z.boolean() })

// ---------------------------------------------------------------------------
// Entradas: cadastros
// ---------------------------------------------------------------------------

/** POST /categories */
export const categoryCreateSchema = z.strictObject({
  name: nameSchema,
  color: hexColorSchema,
  emoji: z.string().max(16).default(''),
  keywords: wordListSchema.default([]),
  monthlyBudgetCents: centsNonNegativeSchema.nullable().default(null),
})
/** PATCH /categories/:id (`archived: false` desarquiva). */
export const categoryUpdateSchema = z.strictObject({
  name: nameSchema.optional(),
  color: hexColorSchema.optional(),
  emoji: z.string().max(16).optional(),
  keywords: wordListSchema.optional(),
  monthlyBudgetCents: centsNonNegativeSchema.nullable().optional(),
  archived: z.boolean().optional(),
})

const paymentMethodFields = {
  name: nameSchema,
  kind: payKindSchema,
  aliases: wordListSchema.default([]),
  closingDay: dayOfMonthSchema.nullable().default(null),
  dueDay: dayOfMonthSchema.nullable().default(null),
  limitCents: centsNonNegativeSchema.nullable().default(null),
}

/** Cartão de crédito exige fechamento e vencimento; as outras formas não os têm. */
export function checkPaymentMethodDays(
  pm: { kind: PaymentMethod['kind']; closingDay: number | null; dueDay: number | null; limitCents?: number | null },
  ctx: z.RefinementCtx,
): void {
  if (pm.kind === 'credit') {
    if (pm.closingDay === null) ctx.addIssue({ code: 'custom', path: ['closingDay'], message: 'Cartão de crédito precisa do dia de fechamento' })
    if (pm.dueDay === null) ctx.addIssue({ code: 'custom', path: ['dueDay'], message: 'Cartão de crédito precisa do dia de vencimento' })
  } else {
    if (pm.closingDay !== null) ctx.addIssue({ code: 'custom', path: ['closingDay'], message: 'Só cartão de crédito tem fechamento' })
    if (pm.dueDay !== null) ctx.addIssue({ code: 'custom', path: ['dueDay'], message: 'Só cartão de crédito tem vencimento' })
    if (pm.limitCents != null) ctx.addIssue({ code: 'custom', path: ['limitCents'], message: 'Só cartão de crédito tem limite' })
  }
}

/** POST /payment-methods */
export const paymentMethodCreateSchema = z.strictObject(paymentMethodFields).superRefine(checkPaymentMethodDays)
/**
 * PATCH /payment-methods/:id. Campos parciais: a regra de crédito
 * (`checkPaymentMethodDays`) deve ser aplicada pelo servidor sobre o registro mesclado.
 */
export const paymentMethodUpdateSchema = z.strictObject({
  name: nameSchema.optional(),
  kind: payKindSchema.optional(),
  aliases: wordListSchema.optional(),
  closingDay: dayOfMonthSchema.nullable().optional(),
  dueDay: dayOfMonthSchema.nullable().optional(),
  limitCents: centsNonNegativeSchema.nullable().optional(),
  archived: z.boolean().optional(),
})

/** PATCH /settings */
export const settingsUpdateSchema = z.strictObject({
  defaultPaymentMethodId: idSchema.nullable().optional(),
  defaultCreditCardId: idSchema.nullable().optional(),
  theme: themeSchema.optional(),
  reminderEnabled: z.boolean().optional(),
  reminderTime: timeOfDaySchema.optional(),
})

// ---------------------------------------------------------------------------
// Entradas: lançamentos e transações
// ---------------------------------------------------------------------------

export const entryOverridesSchema = z.strictObject({
  categoryId: idSchema.nullable().optional(),
  paymentMethodId: idSchema.nullable().optional(),
  date: isoDateSchema.optional(),
  amountCents: centsSchema.optional(),
  kind: kindSchema.optional(),
  title: titleSchema.optional(),
  /** `null` força sem parcelas, mesmo que o texto diga "10x". */
  installments: z
    .strictObject({ count: z.int().min(2).max(99), mode: z.enum(['total', 'each']) })
    .nullable()
    .optional(),
})

/** POST /entries e POST /v1/entries. `clientId` torna o envio idempotente. */
export const entryBodySchema = z.strictObject({
  text: z.string().trim().min(1, 'Escreva o lançamento').max(500),
  clientId: z.string().trim().min(1).max(128),
  overrides: entryOverridesSchema.optional(),
})

/** POST /transactions (formulário completo). */
export const transactionCreateSchema = z.strictObject({
  clientId: z.string().trim().min(1).max(128).nullable().optional(),
  title: titleSchema,
  amountCents: centsSchema,
  kind: kindSchema,
  date: isoDateSchema,
  categoryId: idSchema.nullable().default(null),
  paymentMethodId: idSchema.nullable().default(null),
  /** Omitido = regra de status inicial por forma de pagamento e data (spec 5.2). */
  status: statusSchema.optional(),
  note: noteSchema.nullable().default(null),
})

/** PATCH /transactions/:id */
export const transactionUpdateSchema = z.strictObject({
  title: titleSchema.optional(),
  amountCents: centsSchema.optional(),
  kind: kindSchema.optional(),
  date: isoDateSchema.optional(),
  categoryId: idSchema.nullable().optional(),
  paymentMethodId: idSchema.nullable().optional(),
  status: statusSchema.optional(),
  note: noteSchema.nullable().optional(),
})

/** Uma linha de POST /imports (já lida do arquivo e revisada na prévia). */
export const importItemSchema = z.strictObject({
  /** Chave estável da linha no arquivo: reimportar não duplica. */
  clientId: z.string().trim().min(1).max(128),
  title: titleSchema,
  amountCents: centsSchema,
  kind: kindSchema,
  date: isoDateSchema,
  categoryId: idSchema.nullable().default(null),
  /** Estorno/crédito na fatura (receita que reduz o total do cartão). */
  adjustment: z.boolean().default(false),
})

/**
 * POST /imports: lote de lançamentos de um extrato ou fatura. Com cartão de crédito e
 * `statementMonth`, tudo entra naquela fatura (a do arquivo), sem depender do dia de fechamento.
 */
export const importBodySchema = z.strictObject({
  paymentMethodId: idSchema.nullable().default(null),
  statementMonth: monthKeySchema.nullable().default(null),
  items: z.array(importItemSchema).min(1).max(1000),
})

export const importResultSchema = z.object({ created: z.int().nonnegative(), skipped: z.int().nonnegative() })

// ---------------------------------------------------------------------------
// Entradas: recorrências
// ---------------------------------------------------------------------------

const endsAfterStart = (r: { startsOn?: string; endsOn?: string | null }, ctx: z.RefinementCtx) => {
  if (r.startsOn && r.endsOn && r.endsOn < r.startsOn) {
    ctx.addIssue({ code: 'custom', path: ['endsOn'], message: 'O fim não pode ser antes do início' })
  }
}

/** POST /recurrences */
export const recurrenceCreateSchema = z
  .strictObject({
    title: titleSchema,
    amountCents: centsSchema,
    kind: kindSchema,
    categoryId: idSchema.nullable().default(null),
    paymentMethodId: idSchema.nullable().default(null),
    dayOfMonth: dayOfMonthSchema,
    startsOn: isoDateSchema,
    endsOn: isoDateSchema.nullable().default(null),
    active: z.boolean().default(true),
  })
  .superRefine(endsAfterStart)

const recurrenceUpdateShape = {
  title: titleSchema.optional(),
  amountCents: centsSchema.optional(),
  kind: kindSchema.optional(),
  categoryId: idSchema.nullable().optional(),
  paymentMethodId: idSchema.nullable().optional(),
  dayOfMonth: dayOfMonthSchema.optional(),
  startsOn: isoDateSchema.optional(),
  endsOn: isoDateSchema.nullable().optional(),
  active: z.boolean().optional(),
}

/** PATCH /recurrences/:id (o servidor revalida fim >= início sobre o registro mesclado). */
export const recurrenceUpdateSchema = z.strictObject(recurrenceUpdateShape).superRefine(endsAfterStart)

// ---------------------------------------------------------------------------
// Entradas: tokens, push
// ---------------------------------------------------------------------------

/** POST /tokens */
export const tokenCreateSchema = z.strictObject({ name: nameSchema })
/** Resposta de POST /tokens: o token em claro aparece só aqui, uma vez. */
export const tokenCreatedSchema = z.object({ id: idSchema, name: z.string(), token: z.string() })
/** Item de GET /tokens (nunca inclui o token). */
export const apiTokenSchema = z.object({
  id: idSchema,
  name: z.string(),
  createdAt: timestampSchema,
  lastUsedAt: timestampSchema.nullable(),
  revokedAt: timestampSchema.nullable(),
})

/** POST /push/subscription (formato de PushSubscription.toJSON()). */
export const pushSubscriptionBodySchema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }),
  expirationTime: z.number().nullable().optional(),
  keys: z.strictObject({ p256dh: z.string().min(1), auth: z.string().min(1) }),
})
/** DELETE /push/subscription */
export const pushUnsubscribeBodySchema = z.strictObject({ endpoint: z.url({ protocol: /^https$/ }) })

// ---------------------------------------------------------------------------
// Assistente (Fase 6, A11): ferramentas de escrita viram ações propostas; nada grava antes de confirmar.
// ---------------------------------------------------------------------------

/** Sem `id` a ação cria: os campos de `required` passam a ser obrigatórios. */
function requiredOnCreate(b: { id?: string }, ctx: z.RefinementCtx, required: string[]): void {
  if (b.id) return
  for (const f of required) if ((b as Record<string, unknown>)[f] === undefined) ctx.addIssue({ code: 'custom', path: [f], message: 'Obrigatório ao criar' })
}

/** Argumentos de cada ferramenta de escrita (o mesmo objeto que o modelo envia na chamada). */
export const assistantActionArgsSchemas = {
  create_transaction: transactionCreateSchema.omit({ clientId: true }),
  update_transaction: transactionUpdateSchema.extend({ id: idSchema }),
  delete_transaction: z.strictObject({ id: idSchema }),
  set_transaction_status: z.strictObject({ id: idSchema, status: statusSchema }),
  create_installment_plan: installmentCreateSchema,
  delete_installment_plan: z.strictObject({ id: idSchema }),
  pay_statement: z.strictObject({ paymentMethodId: idSchema, month: monthKeySchema, amountCents: centsSchema.optional() }),
  /** Valor certo da fatura; a diferença vira um lançamento de ajuste. */
  adjust_statement: z.strictObject({ paymentMethodId: idSchema, month: monthKeySchema, targetCents: centsNonNegativeSchema }),
  /** Sem `id` cria (exige name e color); com `id` altera. */
  upsert_category: categoryUpdateSchema.extend({ id: idSchema.optional() }).superRefine((b, ctx) => requiredOnCreate(b, ctx, ['name', 'color'])),
  /** Sem `id` cria (exige name e kind); com `id` altera. A regra do crédito é checada sobre o registro final. */
  upsert_payment_method: paymentMethodUpdateSchema.extend({ id: idSchema.optional() }).superRefine((b, ctx) => requiredOnCreate(b, ctx, ['name', 'kind'])),
  /** Sem `id` cria (exige title, amountCents, kind, dayOfMonth, startsOn); com `id` altera. */
  upsert_recurrence: z
    .strictObject({ id: idSchema.optional(), ...recurrenceUpdateShape })
    .superRefine(endsAfterStart)
    .superRefine((b, ctx) => requiredOnCreate(b, ctx, ['title', 'amountCents', 'kind', 'dayOfMonth', 'startsOn'])),
  /** Sem `id` cria (exige name); com `id` altera. */
  upsert_savings_box: savingsBoxUpdateSchema.extend({ id: idSchema.optional() }).superRefine((b, ctx) => requiredOnCreate(b, ctx, ['name'])),
  set_savings_balance: savingsBalanceBodySchema.extend({ boxId: idSchema }),
} as const

export type AssistantActionType = keyof typeof assistantActionArgsSchemas
export const assistantActionTypes = Object.keys(assistantActionArgsSchemas) as AssistantActionType[]

/** Uma ação proposta pelo assistente: `type` = nome da ferramenta, `args` = argumentos validados. */
export type AssistantAction = { [K in AssistantActionType]: { type: K; args: z.output<(typeof assistantActionArgsSchemas)[K]> } }[AssistantActionType]

export const assistantActionSchema = z.discriminatedUnion(
  'type',
  assistantActionTypes.map((type) => z.strictObject({ type: z.literal(type), args: assistantActionArgsSchemas[type] })) as unknown as [
    z.ZodObject<{ type: z.ZodLiteral<string>; args: z.ZodType }>,
  ],
) as unknown as z.ZodType<AssistantAction>

/** POST /assistant. `history`: trocas anteriores da sessão (até 6), só texto. */
export const assistantBodySchema = z.strictObject({
  message: z.string().trim().min(1, 'Escreva a mensagem').max(1000),
  history: z.array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string().max(4000) })).max(6).optional(),
})

export const assistantProposalSchema = z.object({
  id: idSchema,
  /** Uma linha por ação, gerada pelo servidor (pt-BR, valores em R$). */
  summary: z.array(z.string()),
  actions: z.array(assistantActionSchema),
})
/** Resposta de POST /assistant: resposta + proposta (ou null); `{ unavailable: true }` sem chave ou se o modelo falhar. */
export const assistantResponseSchema = z.union([
  z.object({ reply: z.string(), proposal: assistantProposalSchema.nullable() }),
  z.object({ unavailable: z.literal(true) }),
])
/** Resposta de POST /assistant/proposals/:id/apply (410 vencida, 409 já aplicada, 404 não existe). */
export const assistantApplyResultSchema = z.object({ summary: z.array(z.string()) })

// ---------------------------------------------------------------------------
// Tipos inferidos das entradas
// ---------------------------------------------------------------------------

export type SetupBody = z.infer<typeof setupBodySchema>
export type LoginBody = z.infer<typeof loginBodySchema>
export type PasswordChangeBody = z.infer<typeof passwordChangeBodySchema>
export type CategoryCreate = z.input<typeof categoryCreateSchema>
export type CategoryUpdate = z.infer<typeof categoryUpdateSchema>
export type PaymentMethodCreate = z.input<typeof paymentMethodCreateSchema>
export type PaymentMethodUpdate = z.infer<typeof paymentMethodUpdateSchema>
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>
export type EntryBody = z.infer<typeof entryBodySchema>
export type TransactionCreate = z.input<typeof transactionCreateSchema>
export type TransactionUpdate = z.infer<typeof transactionUpdateSchema>
export type ImportBody = z.input<typeof importBodySchema>
export type ImportResult = z.infer<typeof importResultSchema>
export type RecurrenceCreate = z.input<typeof recurrenceCreateSchema>
export type RecurrenceUpdate = z.infer<typeof recurrenceUpdateSchema>
export type TokenCreate = z.infer<typeof tokenCreateSchema>
export type TokenCreated = z.infer<typeof tokenCreatedSchema>
export type ApiToken = z.infer<typeof apiTokenSchema>
export type PushSubscriptionBody = z.infer<typeof pushSubscriptionBodySchema>
export type ApiError = z.infer<typeof errorSchema>
export type StatementPayBody = z.infer<typeof statementPayBodySchema>
export type SavingsBoxCreate = z.input<typeof savingsBoxCreateSchema>
export type SavingsBoxUpdate = z.infer<typeof savingsBoxUpdateSchema>
export type SavingsBalanceBody = z.infer<typeof savingsBalanceBodySchema>
export type AssistantBody = z.infer<typeof assistantBodySchema>
export type AssistantProposal = z.infer<typeof assistantProposalSchema>
export type AssistantResponse = z.infer<typeof assistantResponseSchema>
export type AssistantApplyResult = z.infer<typeof assistantApplyResultSchema>
export type InstallmentCreate = z.input<typeof installmentCreateSchema>
export type InstallmentUpdate = z.infer<typeof installmentUpdateSchema>
export type Passkey = z.infer<typeof passkeySchema>
export type Session = z.infer<typeof sessionSchema>
export type DeleteResult = z.infer<typeof deleteResultSchema>

// ---------------------------------------------------------------------------
// Asserções de tipo: o schema e o contrato de types.ts não podem divergir.
// ---------------------------------------------------------------------------

type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Assert<T extends true> = T

export type SchemaContractChecks = [
  Assert<Equals<z.infer<typeof categorySchema>, Category>>,
  Assert<Equals<z.infer<typeof paymentMethodSchema>, PaymentMethod>>,
  Assert<Equals<z.infer<typeof transactionSchema>, Transaction>>,
  Assert<Equals<z.infer<typeof recurrenceSchema>, Recurrence>>,
  Assert<Equals<z.infer<typeof statementSchema>, Statement>>,
  Assert<Equals<z.infer<typeof monthTotalsSchema>, MonthTotals>>,
  Assert<Equals<z.infer<typeof monthViewSchema>, MonthView>>,
  Assert<Equals<z.infer<typeof settingsSchema>, Settings>>,
  Assert<Equals<z.infer<typeof parserContextSchema>, ParserContext>>,
  Assert<Equals<z.infer<typeof parsedEntrySchema>, ParsedEntry>>,
  Assert<Equals<z.infer<typeof entryOverridesSchema>, EntryOverrides>>,
  Assert<Equals<z.infer<typeof entryResultSchema>, EntryResult>>,
  Assert<Equals<z.infer<typeof storySchema>, Story>>,
  Assert<Equals<z.infer<typeof metricsSchema>, Metrics>>,
  Assert<Equals<z.infer<typeof savingsBoxSchema>, SavingsBox>>,
  Assert<Equals<z.infer<typeof savingsOverviewSchema>, SavingsOverview>>,
  Assert<Equals<z.infer<typeof installmentPlanSchema>, InstallmentPlan>>,
  Assert<Equals<z.infer<typeof installmentSummarySchema>, InstallmentSummary>>,
]
