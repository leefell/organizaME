import { eq, getTableColumns } from 'drizzle-orm'
import type { Category, PaymentMethod, Recurrence, Settings, Transaction } from '../../shared/types.ts'
import { categories, installmentPlans, paymentMethods, recurrences, settings, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'

const iso = (d: Date | null) => (d ? d.toISOString() : null)

export const toCategory = (r: typeof categories.$inferSelect): Category => ({
  id: r.id,
  name: r.name,
  color: r.color,
  emoji: r.emoji,
  keywords: r.keywords,
  monthlyBudgetCents: r.monthlyBudgetCents,
  archivedAt: iso(r.archivedAt),
})

export const toPaymentMethod = (r: typeof paymentMethods.$inferSelect): PaymentMethod => ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  aliases: r.aliases,
  closingDay: r.closingDay,
  dueDay: r.dueDay,
  limitCents: r.limitCents,
  archivedAt: iso(r.archivedAt),
})

export const toRecurrence = (r: typeof recurrences.$inferSelect): Recurrence => ({
  id: r.id,
  title: r.title,
  amountCents: r.amountCents,
  kind: r.kind,
  categoryId: r.categoryId,
  paymentMethodId: r.paymentMethodId,
  dayOfMonth: r.dayOfMonth,
  startsOn: r.startsOn,
  endsOn: r.endsOn,
  active: r.active,
})

export const toSettings = (r: typeof settings.$inferSelect): Settings => ({
  defaultPaymentMethodId: r.defaultPaymentMethodId,
  defaultCreditCardId: r.defaultCreditCardId,
  theme: r.theme,
  reminderEnabled: r.reminderEnabled,
  reminderTime: r.reminderTime,
})

type TxRow = typeof transactions.$inferSelect & { installmentCount: number | null }

export const toTransaction = (r: TxRow): Transaction => ({
  id: r.id,
  clientId: r.clientId,
  title: r.title,
  amountCents: r.amountCents,
  kind: r.kind,
  date: r.date,
  categoryId: r.categoryId,
  paymentMethodId: r.paymentMethodId,
  status: r.status,
  note: r.note,
  installmentPlanId: r.installmentPlanId,
  installmentNumber: r.installmentNumber,
  installmentCount: r.installmentCount,
  recurrenceId: r.recurrenceId,
  recurrenceMonth: r.recurrenceMonth,
  statementMonth: r.statementMonth,
  ...(r.adjustment ? { adjustment: true as const } : {}),
  ...(r.carryover ? { carryover: true as const } : {}),
  createdAt: r.createdAt.toISOString(),
})

/** Select de transações já com o total de parcelas do plano. Ocorrências `skipped` nunca saem daqui. */
export function selectTransactions(db: Db) {
  return db
    .select({ ...getTableColumns(transactions), installmentCount: installmentPlans.count })
    .from(transactions)
    .leftJoin(installmentPlans, eq(transactions.installmentPlanId, installmentPlans.id))
}

/** Linha única de settings (cria com os padrões se ainda não existir). */
export async function getSettingsRow(db: Db): Promise<typeof settings.$inferSelect> {
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing()
  const [row] = await db.select().from(settings).where(eq(settings.id, 1))
  return row!
}

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
