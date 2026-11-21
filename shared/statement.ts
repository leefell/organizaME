import { addMonthsClamped, clampDay, monthKeyOf, parseISODate } from './dates.ts'
import type { ISODate, MonthKey } from './types.ts'

/**
 * Fatura de uma compra no crédito. Compra até o fechamento (inclusive) entra na fatura que fecha
 * naquele mês; depois, na do mês seguinte. O vencimento é o primeiro `dueDay` estritamente depois
 * do fechamento, e a fatura leva o nome do mês de vencimento. Dias 29–31 inexistentes viram o último dia.
 */
export function statementFor(purchase: ISODate, closingDay: number, dueDay: number): { month: MonthKey; closingDate: ISODate; dueDate: ISODate } {
  const { year, month } = parseISODate(purchase)
  let closingDate = clampDay(year, month, closingDay)
  if (purchase > closingDate) closingDate = addMonthsClamped(`${monthKeyOf(closingDate)}-01`, 1, closingDay)

  const c = parseISODate(closingDate)
  let dueDate = clampDay(c.year, c.month, dueDay)
  if (dueDate <= closingDate) dueDate = addMonthsClamped(`${monthKeyOf(closingDate)}-01`, 1, dueDay)

  return { month: monthKeyOf(dueDate), closingDate, dueDate }
}
