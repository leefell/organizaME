import type { EntryResult, Transaction } from '@shared/types.ts'
import { dateLabel } from '@/features/composer/labels.ts'
import { formatBRL } from '@/lib/format.ts'

/** Chave estável: a linha é a mesma do "voo" local ao otimista e ao salvo. */
export const rowKey = (t: Transaction) => t.clientId ?? t.id

const brl = (c: number) => formatBRL(c, { hideZeroCents: true })

/** Frase de retorno depois de lançar (spec 5.2, passo 4). */
export function feedbackMessage(result: EntryResult, categoryLabel: string | null, today: string): string {
  const first = result.transactions[0]
  const { remainingBudgetCents: rem, freeCents } = result.feedback
  let msg: string
  if (first?.kind === 'income') msg = `Entrou. Livres: ${brl(freeCents)}`
  else if (categoryLabel && rem !== null) msg = rem >= 0 ? `${categoryLabel}: sobram ${brl(rem)}` : `${categoryLabel}: passou ${brl(-rem)} da meta`
  else msg = `Livres no mês: ${brl(freeCents)}`
  if (first && first.date !== today) msg = `${dateLabel(first.date, today)} · ${msg}`
  return msg
}

