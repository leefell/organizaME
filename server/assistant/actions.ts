import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { APP_TZ, monthName, todayIn } from '../../shared/dates.ts'
import { formatBRL } from '../../shared/money.ts'
import { checkPaymentMethodDays, type AssistantAction } from '../../shared/schemas.ts'
import { categories, installmentPlans, paymentMethods, recurrences, savingsBoxes, savingsSnapshots, transactions } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { DomainError } from '../services/errors.ts'
import { createInstallmentPlan } from '../services/installments.ts'
import { isUuid, toPaymentMethod } from '../services/mappers.ts'
import { statementDates, statementsFor } from '../services/month-view.ts'
import { payStatement } from '../services/statements.ts'
import { createTransaction, deleteTransaction, getVisibleTransaction, recalcStatements, updateTransaction } from '../services/transactions.ts'

type Table = typeof categories | typeof paymentMethods | typeof installmentPlans | typeof recurrences | typeof savingsBoxes

async function exists(db: Db, table: Table, id: string | null | undefined): Promise<boolean> {
  if (!id) return true
  if (!isUuid(id)) return false
  const [row] = await db.select({ id: table.id }).from(table).where(eq(table.id, id))
  return !!row
}

async function creditCard(db: Db, id: string) {
  const [pm] = isUuid(id) ? await db.select().from(paymentMethods).where(eq(paymentMethods.id, id)) : []
  return pm && pm.kind === 'credit' && pm.closingDay !== null && pm.dueDay !== null ? pm : null
}

/**
 * Confere os ids que a ação cita (e regras que dependem do banco). Devolve a mensagem de erro que
 * vai para o modelo, ou null se a ação pode entrar na proposta.
 */
export async function checkAction(db: Db, a: AssistantAction): Promise<string | null> {
  const cat = (id: string | null | undefined) => exists(db, categories, id)
  const pm = (id: string | null | undefined) => exists(db, paymentMethods, id)
  const tx = async (id: string) => !!(await getVisibleTransaction(db, id))
  switch (a.type) {
    case 'create_transaction':
      return !(await cat(a.args.categoryId)) ? 'categoryId desconhecido' : !(await pm(a.args.paymentMethodId)) ? 'paymentMethodId desconhecido' : null
    case 'update_transaction':
      if (!(await tx(a.args.id))) return 'transação não encontrada'
      return !(await cat(a.args.categoryId)) ? 'categoryId desconhecido' : !(await pm(a.args.paymentMethodId)) ? 'paymentMethodId desconhecido' : null
    case 'delete_transaction':
    case 'set_transaction_status':
      return (await tx(a.args.id)) ? null : 'transação não encontrada'
    case 'create_installment_plan':
      if (!(await creditCard(db, a.args.paymentMethodId))) return 'paymentMethodId precisa ser um cartão de crédito existente'
      return (await cat(a.args.categoryId)) ? null : 'categoryId desconhecido'
    case 'delete_installment_plan':
      return (await exists(db, installmentPlans, a.args.id)) ? null : 'parcelamento não encontrado'
    case 'pay_statement':
    case 'adjust_statement':
      return (await creditCard(db, a.args.paymentMethodId)) ? null : 'paymentMethodId precisa ser um cartão de crédito existente'
    case 'upsert_category':
      return (await cat(a.args.id)) ? null : 'categoria não encontrada'
    case 'upsert_payment_method': {
      const { id, ...fields } = a.args
      const rest = Object.fromEntries(Object.entries(fields).filter(([k]) => k !== 'archived'))
      const [current] = id && isUuid(id) ? await db.select().from(paymentMethods).where(eq(paymentMethods.id, id)) : []
      if (id && !current) return 'forma de pagamento não encontrada'
      const merged = { kind: 'pix' as const, closingDay: null, dueDay: null, limitCents: null, ...current, ...rest }
      const check = z.object({}).superRefine((_, ctx) => checkPaymentMethodDays(merged, ctx)).safeParse({})
      return check.success ? null : check.error.issues.map((i) => i.message).join('; ')
    }
    case 'upsert_recurrence':
      if (!(await exists(db, recurrences, a.args.id))) return 'recorrência não encontrada'
      return !(await cat(a.args.categoryId)) ? 'categoryId desconhecido' : !(await pm(a.args.paymentMethodId)) ? 'paymentMethodId desconhecido' : null
    case 'upsert_savings_box':
      return (await exists(db, savingsBoxes, a.args.id)) ? null : 'caixinha não encontrada'
    case 'set_savings_balance':
      return (await exists(db, savingsBoxes, a.args.boxId)) ? null : 'caixinha não encontrada'
  }
}

/** Uma linha em pt-BR por ação, gerada a partir das ações (nunca pelo modelo). */
export async function summarizeAction(db: Db, a: AssistantAction): Promise<string> {
  const name = async (table: Table & { name?: unknown }, id: string | null | undefined, fallback = '') => {
    if (!id || !isUuid(id)) return fallback
    const [row] = (await db.select().from(table).where(eq(table.id, id))) as { name?: string; title?: string }[]
    return row?.name ?? row?.title ?? fallback
  }
  const txTitle = async (id: string) => {
    const t = await getVisibleTransaction(db, id)
    return t ? `"${t.title}" (${formatBRL(t.amountCents)}, ${t.date.split('-').reverse().join('/')})` : 'lançamento'
  }
  const brl = (c: number) => formatBRL(c)
  /** Campos que o dono precisa ver para confirmar um cadastro (meta, dias do cartão, valor...). */
  const details = (args: object): string => {
    const v = args as Record<string, unknown>
    const out: string[] = []
    if (v.id && typeof v.name === 'string') out.push(`nome "${v.name}"`)
    if ('monthlyBudgetCents' in v) out.push(typeof v.monthlyBudgetCents === 'number' ? `meta de ${brl(v.monthlyBudgetCents)} por mês` : 'sem meta')
    if ('goalCents' in v) out.push(typeof v.goalCents === 'number' ? `meta de ${brl(v.goalCents)}` : 'sem meta')
    if (typeof v.amountCents === 'number') out.push(`valor ${brl(v.amountCents)}`)
    if (typeof v.dayOfMonth === 'number') out.push(`todo dia ${v.dayOfMonth}`)
    if (typeof v.closingDay === 'number') out.push(`fecha dia ${v.closingDay}`)
    if (typeof v.dueDay === 'number') out.push(`vence dia ${v.dueDay}`)
    if (typeof v.emoji === 'string') out.push(v.emoji)
    if (v.archived === true) out.push('arquivar')
    return out.length ? `: ${out.join(', ')}` : ''
  }
  switch (a.type) {
    case 'create_transaction': {
      const pmName = await name(paymentMethods, a.args.paymentMethodId)
      return `Lançar ${a.args.kind === 'income' ? 'receita' : 'despesa'} "${a.args.title}" de ${brl(a.args.amountCents)} em ${a.args.date.split('-').reverse().join('/')}${pmName ? ` no ${pmName}` : ''}`
    }
    case 'update_transaction': {
      const { id, ...rest } = a.args
      const changes = Object.entries(rest).map(([k, v]) => (k === 'amountCents' ? `valor ${brl(v as number)}` : k === 'title' ? `título "${v}"` : k === 'date' ? `data ${String(v).split('-').reverse().join('/')}` : k === 'status' ? (v === 'paid' ? 'pago' : 'pendente') : k))
      return `Alterar ${await txTitle(id)}: ${changes.join(', ') || 'sem mudanças'}`
    }
    case 'delete_transaction':
      return `Apagar ${await txTitle(a.args.id)}`
    case 'set_transaction_status':
      return `Marcar ${await txTitle(a.args.id)} como ${a.args.status === 'paid' ? 'pago' : 'pendente'}`
    case 'create_installment_plan': {
      const n = a.args.count ?? '?'
      const total = a.args.amountMode === 'each' && a.args.count ? a.args.amountCents * a.args.count : a.args.amountCents
      return `Criar parcelamento "${a.args.title}" de ${brl(total)} em ${a.args.count ? n : `parcelas até ${monthName(a.args.lastMonth!)}`}${a.args.count ? 'x' : ''} no ${await name(paymentMethods, a.args.paymentMethodId, 'cartão')}, a partir de ${monthName(a.args.firstMonth)}`
    }
    case 'delete_installment_plan':
      return `Apagar o parcelamento "${await name(installmentPlans, a.args.id, '?')}" e todas as parcelas`
    case 'pay_statement':
      return `Pagar a fatura de ${monthName(a.args.month)} do ${await name(paymentMethods, a.args.paymentMethodId, 'cartão')}${a.args.amountCents ? ` com ${brl(a.args.amountCents)}` : ' (total)'}`
    case 'adjust_statement':
      return `Ajustar a fatura de ${monthName(a.args.month)} do ${await name(paymentMethods, a.args.paymentMethodId, 'cartão')} para ${brl(a.args.targetCents)}`
    case 'upsert_category':
      return (a.args.id ? `Alterar a categoria "${await name(categories, a.args.id)}"` : `Criar a categoria "${a.args.name}"`) + details(a.args)
    case 'upsert_payment_method':
      return (a.args.id ? `Alterar a forma de pagamento "${await name(paymentMethods, a.args.id)}"` : `Criar a forma de pagamento "${a.args.name}"`) + details(a.args)
    case 'upsert_recurrence':
      return a.args.id
        ? `Alterar a recorrência "${await name(recurrences, a.args.id)}"` + details(a.args)
        : `Criar a recorrência "${a.args.title}" de ${brl(a.args.amountCents!)} todo dia ${a.args.dayOfMonth}`
    case 'upsert_savings_box':
      return (a.args.id ? `Alterar a caixinha "${await name(savingsBoxes, a.args.id)}"` : `Criar a caixinha "${a.args.name}"`) + details(a.args)
    case 'set_savings_balance':
      return `Atualizar o saldo da caixinha "${await name(savingsBoxes, a.args.boxId)}" para ${brl(a.args.balanceCents)}`
  }
}

/**
 * Lançamento de ajuste: diferença entre o valor certo e o total atual da fatura. Positiva = despesa,
 * negativa = crédito (receita com `adjustment`) que reduz o total. Conta nos totais do mês.
 */
async function adjustStatement(db: Db, paymentMethodId: string, month: string, targetCents: number, today: string): Promise<void> {
  const card = await creditCard(db, paymentMethodId)
  if (!card) throw new DomainError(422, 'not_credit_card')
  const current = (await statementsFor(db, month, today)).find((s) => s.paymentMethodId === paymentMethodId)?.totalCents ?? 0
  const diff = targetCents - current
  if (diff === 0) return
  const { closingDate } = statementDates(month, card.closingDay!, card.dueDay!)
  await db.insert(transactions).values({
    title: `Ajuste da fatura de ${monthName(month)}`,
    amountCents: Math.abs(diff),
    kind: diff > 0 ? 'expense' : 'income',
    date: closingDate,
    categoryId: null,
    paymentMethodId,
    status: 'pending',
    statementMonth: month,
    adjustment: true,
  })
}

const archivedAt = (archived: boolean | undefined, now: Date) => (archived === undefined ? {} : { archivedAt: archived ? now : null })

/** Aplica uma ação com os serviços existentes. Chamado dentro da transação do apply. */
export async function applyAction(db: Db, a: AssistantAction, now: Date): Promise<void> {
  const today = todayIn(APP_TZ, now)
  switch (a.type) {
    case 'create_transaction':
      await createTransaction(db, a.args, today)
      return
    case 'update_transaction': {
      const { id, ...rest } = a.args
      await updateTransaction(db, id, rest)
      return
    }
    case 'delete_transaction':
      await deleteTransaction(db, a.args.id)
      return
    case 'set_transaction_status':
      await updateTransaction(db, a.args.id, { status: a.args.status })
      return
    case 'create_installment_plan':
      await createInstallmentPlan(db, a.args, now)
      return
    case 'delete_installment_plan': {
      const [row] = await db.delete(installmentPlans).where(eq(installmentPlans.id, a.args.id)).returning()
      if (!row) throw new DomainError(404, 'not_found')
      return
    }
    case 'pay_statement':
      await payStatement(db, a.args.paymentMethodId, a.args.month, a.args.amountCents, now)
      return
    case 'adjust_statement':
      await adjustStatement(db, a.args.paymentMethodId, a.args.month, a.args.targetCents, today)
      return
    case 'upsert_category': {
      const { id, archived, ...rest } = a.args
      if (id) await db.update(categories).set({ ...rest, ...archivedAt(archived, now) }).where(eq(categories.id, id))
      else await db.insert(categories).values({ ...rest, name: rest.name!, color: rest.color! })
      return
    }
    case 'upsert_payment_method': {
      const { id, archived, ...rest } = a.args
      if (!id) {
        await db.insert(paymentMethods).values({ ...rest, name: rest.name!, kind: rest.kind! })
        return
      }
      const [current] = await db.select().from(paymentMethods).where(eq(paymentMethods.id, id))
      if (!current) throw new DomainError(404, 'not_found')
      const [updated] = await db.update(paymentMethods).set({ ...rest, ...archivedAt(archived, now) }).where(eq(paymentMethods.id, id)).returning()
      const changed = updated!.kind !== current.kind || updated!.closingDay !== current.closingDay || updated!.dueDay !== current.dueDay
      if (changed) await recalcStatements(db, toPaymentMethod(updated!), today)
      return
    }
    case 'upsert_recurrence': {
      const { id, ...rest } = a.args
      if (id) await db.update(recurrences).set(rest).where(eq(recurrences.id, id))
      else await db.insert(recurrences).values({ ...rest, title: rest.title!, amountCents: rest.amountCents!, kind: rest.kind!, dayOfMonth: rest.dayOfMonth!, startsOn: rest.startsOn! })
      return
    }
    case 'upsert_savings_box': {
      const { id, archived, ...rest } = a.args
      if (id) await db.update(savingsBoxes).set({ ...rest, ...archivedAt(archived, now) }).where(eq(savingsBoxes.id, id))
      else await db.insert(savingsBoxes).values({ ...rest, name: rest.name! })
      return
    }
    case 'set_savings_balance':
      await db
        .insert(savingsSnapshots)
        .values({ boxId: a.args.boxId, balanceCents: a.args.balanceCents, recordedOn: a.args.recordedOn ?? today })
        .onConflictDoUpdate({ target: [savingsSnapshots.boxId, savingsSnapshots.recordedOn], set: { balanceCents: a.args.balanceCents } })
      return
  }
}
