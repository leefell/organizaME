import { addMonthsClamped, parseISODate } from './dates.ts'
import type { Cents, ISODate, MonthKey } from './types.ts'

/**
 * Divide o total em `count` parcelas mensais. A sobra (total mod count) vai para as
 * primeiras parcelas, 1 centavo cada, e a soma sempre fecha o total. As datas seguem mês a mês
 * no dia da primeira, clampando no fim do mês (31/01 → 28/02 → 31/03).
 */
export function splitInstallments(totalCents: Cents, count: number, firstDate: ISODate): { number: number; amountCents: Cents; date: ISODate }[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) throw new Error('Total precisa ser centavos inteiros > 0')
  if (!Number.isInteger(count) || count < 1) throw new Error('Número de parcelas inválido')
  if (totalCents < count) throw new Error('Total menor que o número de parcelas')
  const base = Math.floor(totalCents / count)
  const remainder = totalCents % count
  const anchor = parseISODate(firstDate).day
  return Array.from({ length: count }, (_, i) => ({
    number: i + 1,
    amountCents: base + (i < remainder ? 1 : 0),
    date: addMonthsClamped(firstDate, i, anchor),
  }))
}

/** Quantos meses de `first` a `last`, contando os dois (2026-08 → 2027-07 = 12). Negativo/zero se `last` vem antes. */
export function countBetweenMonths(first: MonthKey, last: MonthKey): number {
  const n = (k: MonthKey) => Number(k.slice(0, 4)) * 12 + Number(k.slice(5, 7))
  return n(last) - n(first) + 1
}
