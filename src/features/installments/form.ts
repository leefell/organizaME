import { addMonthsToKey } from '@shared/dates.ts'
import { countBetweenMonths } from '@shared/installments.ts'
import { parseAmount } from '@shared/money.ts'
import type { Cents, MonthKey } from '@shared/types.ts'
import { isMonthKey } from '@/lib/format.ts'

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] as const

/** '2027-07' → 'jul/2027'. */
export function shortMonth(month: MonthKey): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1] ?? ''}/${month.slice(0, 4)}`
}

export const MIN_COUNT = 2
export const MAX_COUNT = 99

/** Número de parcelas digitado, se for um inteiro de 2 a 99. */
export function parseCount(v: string): number | null {
  if (!/^\d{1,2}$/.test(v.trim())) return null
  const n = Number(v)
  return n >= MIN_COUNT && n <= MAX_COUNT ? n : null
}

/**
 * Nº de parcelas e mês da última andam juntos: mexer num recalcula o outro
 * (contando o primeiro e o último mês, como o servidor).
 */
export interface PeriodState {
  firstMonth: string
  count: string
  lastMonth: string
}

export function withCount(s: PeriodState, count: string): PeriodState {
  const n = parseCount(count)
  return { ...s, count, lastMonth: n && isMonthKey(s.firstMonth) ? addMonthsToKey(s.firstMonth, n - 1) : s.lastMonth }
}

export function withLastMonth(s: PeriodState, lastMonth: string): PeriodState {
  if (!isMonthKey(lastMonth) || !isMonthKey(s.firstMonth)) return { ...s, lastMonth }
  const n = countBetweenMonths(s.firstMonth, lastMonth)
  return { ...s, lastMonth, count: n >= 1 ? String(n) : s.count }
}

export function withFirstMonth(s: PeriodState, firstMonth: string): PeriodState {
  return withCount({ ...s, firstMonth }, s.count)
}

export interface Preview {
  count: number
  eachCents: Cents
  totalCents: Cents
  lastMonth: MonthKey
}

/** Prévia "12x de R$ X · última em mês/ano" (a sobra de centavos vai para as primeiras parcelas). */
export function previewOf(amount: string, mode: 'total' | 'each', s: PeriodState): Preview | null {
  const cents = parseAmount(amount)
  const count = parseCount(s.count)
  if (cents === null || cents <= 0 || count === null || !isMonthKey(s.firstMonth)) return null
  const totalCents = mode === 'each' ? cents * count : cents
  if (totalCents < count) return null
  return { count, eachCents: mode === 'each' ? cents : Math.ceil(totalCents / count), totalCents, lastMonth: addMonthsToKey(s.firstMonth, count - 1) }
}
