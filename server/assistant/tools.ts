import { and, desc, eq, gte, ilike, lte } from 'drizzle-orm'
import { z } from 'zod'
import { APP_TZ, todayIn } from '../../shared/dates.ts'
import { assistantActionArgsSchemas, assistantActionTypes, idSchema, isoDateSchema, monthKeySchema } from '../../shared/schemas.ts'
import type { Transaction } from '../../shared/types.ts'
import { recurrences, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { listInstallments } from '../services/installments.ts'
import { selectTransactions, toRecurrence, toTransaction } from '../services/mappers.ts'
import { getMonthView, statementsFor } from '../services/month-view.ts'
import { savingsOverview } from '../services/savings.ts'
import type { ToolDeclaration } from './model.ts'

/** Só os campos que o modelo precisa (sem ids internos de cliente, datas de criação etc.). */
const slim = (t: Transaction) => ({
  id: t.id,
  title: t.title,
  amountCents: t.amountCents,
  kind: t.kind,
  date: t.date,
  categoryId: t.categoryId,
  paymentMethodId: t.paymentMethodId,
  status: t.status,
  statementMonth: t.statementMonth,
  installment: t.installmentPlanId ? { planId: t.installmentPlanId, number: t.installmentNumber, count: t.installmentCount } : null,
  ...(t.projected ? { projected: true } : {}),
})

interface ReadTool<S extends z.ZodType> {
  description: string
  schema: S
  run: (db: Db, args: z.output<S>, now: Date) => Promise<unknown>
}
const readTool = <S extends z.ZodType>(t: ReadTool<S>) => t

/** Ferramentas de leitura: executadas na hora, dentro do loop. */
export const readTools = {
  get_month: readTool({
    description: 'Visão de um mês: totais (entrou, saiu, livres), faturas que vencem nele e lançamentos.',
    schema: z.strictObject({ month: monthKeySchema }),
    run: async (db, { month }, now) => {
      const v = await getMonthView(db, month, todayIn(APP_TZ, now), now)
      return { month, totals: v.totals, statements: v.statements, transactions: v.transactions.slice(0, 200).map(slim) }
    },
  }),
  search_transactions: readTool({
    description: 'Busca lançamentos por texto do título, categoria, forma de pagamento e intervalo de datas (mais recentes primeiro).',
    schema: z.strictObject({
      text: z.string().max(100).optional(),
      categoryId: idSchema.optional(),
      paymentMethodId: idSchema.optional(),
      from: isoDateSchema.optional(),
      to: isoDateSchema.optional(),
      limit: z.int().min(1).max(50).optional(),
    }),
    run: async (db, a) => {
      const conds = [eq(transactions.skipped, false)]
      if (a.text) conds.push(ilike(transactions.title, `%${a.text.replace(/[%_\\]/g, (c) => `\\${c}`)}%`))
      if (a.categoryId) conds.push(eq(transactions.categoryId, a.categoryId))
      if (a.paymentMethodId) conds.push(eq(transactions.paymentMethodId, a.paymentMethodId))
      if (a.from) conds.push(gte(transactions.date, a.from))
      if (a.to) conds.push(lte(transactions.date, a.to))
      const rows = await selectTransactions(db).where(and(...conds)).orderBy(desc(transactions.date)).limit(a.limit ?? 20)
      return rows.map((r) => slim(toTransaction(r)))
    },
  }),
  get_statement: readTool({
    description: 'Fatura de um cartão num mês de vencimento (YYYY-MM): total, status e compras.',
    schema: z.strictObject({ paymentMethodId: idSchema, month: monthKeySchema }),
    run: async (db, { paymentMethodId, month }, now) => {
      const statement = (await statementsFor(db, month, todayIn(APP_TZ, now))).find((s) => s.paymentMethodId === paymentMethodId) ?? null
      const rows = await selectTransactions(db).where(and(eq(transactions.paymentMethodId, paymentMethodId), eq(transactions.statementMonth, month), eq(transactions.skipped, false)))
      return { statement, transactions: rows.map((r) => slim(toTransaction(r))) }
    },
  }),
  list_installments: readTool({
    description: 'Parcelamentos no cartão: quantas pagas, quanto falta e meses de início e fim.',
    schema: z.strictObject({}),
    run: async (db) => (await listInstallments(db)).map((s) => ({ ...s, items: undefined })),
  }),
  get_savings: readTool({
    description: 'Caixinhas de poupança: saldo de cada uma e total guardado.',
    schema: z.strictObject({}),
    run: async (db) => {
      const o = await savingsOverview(db)
      return { totalCents: o.totalCents, boxes: o.boxes }
    },
  }),
  list_recurrences: readTool({
    description: 'Recorrências (salário, aluguel, assinaturas).',
    schema: z.strictObject({}),
    run: async (db) => (await db.select().from(recurrences).orderBy(recurrences.createdAt)).map(toRecurrence),
  }),
}

export type ReadToolName = keyof typeof readTools
export const isReadTool = (name: string): name is ReadToolName => Object.hasOwn(readTools, name)

const WRITE_DESCRIPTIONS: Record<(typeof assistantActionTypes)[number], string> = {
  create_transaction: 'Propõe um lançamento novo (centavos inteiros, data YYYY-MM-DD).',
  update_transaction: 'Propõe alterar um lançamento existente pelo id.',
  delete_transaction: 'Propõe apagar um lançamento pelo id.',
  set_transaction_status: 'Propõe marcar um lançamento como pago ou pendente.',
  create_installment_plan: 'Propõe cadastrar um parcelamento no cartão de crédito (count OU lastMonth).',
  delete_installment_plan: 'Propõe apagar um parcelamento e todas as parcelas.',
  pay_statement: 'Propõe pagar a fatura de um cartão (sem valor = total).',
  adjust_statement: 'Propõe corrigir o total de uma fatura para targetCents; a diferença vira um lançamento de ajuste.',
  upsert_category: 'Propõe criar (sem id) ou alterar (com id) uma categoria.',
  upsert_payment_method: 'Propõe criar (sem id) ou alterar (com id) uma forma de pagamento ou cartão.',
  upsert_recurrence: 'Propõe criar (sem id) ou alterar (com id) uma recorrência.',
  upsert_savings_box: 'Propõe criar (sem id) ou alterar (com id) uma caixinha.',
  set_savings_balance: 'Propõe atualizar o saldo de uma caixinha.',
}

function jsonSchema(schema: z.ZodType): Record<string, unknown> {
  const out = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>
  delete out.$schema
  return out
}

/** Declarações de todas as ferramentas, a partir dos mesmos Zod que validam as chamadas. */
export const toolDeclarations: ToolDeclaration[] = [
  ...Object.entries(readTools).map(([name, t]) => ({ name, description: t.description, parameters: jsonSchema(t.schema) })),
  ...assistantActionTypes.map((name) => ({
    name,
    description: `${WRITE_DESCRIPTIONS[name]} Não grava nada: só entra na proposta que o dono confirma.`,
    parameters: jsonSchema(assistantActionArgsSchemas[name]),
  })),
]
