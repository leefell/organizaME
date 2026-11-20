import { addMonthsClamped, diffDays, monthName } from '@shared/dates.ts'
import type { Category, ISODate, PaymentMethod } from '@shared/types.ts'

/** 'hoje', 'ontem', 'amanhã', 'anteontem' ou '16/11' (com ano se for outro). */
export function dateLabel(date: ISODate, today: ISODate): string {
  const d = diffDays(today, date)
  if (d === 0) return 'hoje'
  if (d === -1) return 'ontem'
  if (d === -2) return 'anteontem'
  if (d === 1) return 'amanhã'
  const ddmm = `${date.slice(8, 10)}/${date.slice(5, 7)}`
  return date.slice(0, 4) === today.slice(0, 4) ? ddmm : `${ddmm}/${date.slice(0, 4)}`
}

export function categoryName(categories: Category[] | undefined, id: string | null): string | null {
  if (!id) return null
  return categories?.find((c) => c.id === id)?.name ?? null
}

export function methodName(methods: PaymentMethod[] | undefined, id: string | null): string | null {
  if (!id) return null
  return methods?.find((p) => p.id === id)?.name ?? null
}

/** Mês da última parcela, curto: 'nov/2027'. */
export function lastInstallmentLabel(firstDate: ISODate, count: number): string {
  const last = addMonthsClamped(firstDate, count - 1)
  return `${monthName(last.slice(0, 7)).slice(0, 3)}/${last.slice(0, 4)}`
}
