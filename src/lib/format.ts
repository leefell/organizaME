import { APP_TZ, addMonthsToKey, monthKeyOf, todayIn } from '@shared/dates.ts'
import type { MonthKey } from '@shared/types.ts'

/** Ajudantes de formatação da interface. Dinheiro e datas vêm de shared/ (fonte única). */

export { formatBRL } from '@shared/money.ts'
export { todayIn, APP_TZ }

export function today(now: Date = new Date()) {
  return todayIn(APP_TZ, now)
}

export function currentMonth(now: Date = new Date()): MonthKey {
  return monthKeyOf(today(now))
}

export const shiftMonth = addMonthsToKey

const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const

/** '2026-11' → 'novembro' (ou 'novembro de 2027' fora do ano de referência). */
export function monthName(month: MonthKey, referenceYear?: number): string {
  const [y, m] = month.split('-').map(Number)
  const name = MONTHS[(m ?? 1) - 1] ?? ''
  return referenceYear !== undefined && y !== referenceYear ? `${name} de ${y}` : name
}

export function isMonthKey(v: string | undefined): v is MonthKey {
  return !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
}
