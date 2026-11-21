import { statementFor } from '../../shared/statement.ts'
import type { ISODate, Kind, MonthKey, PaymentMethod } from '../../shared/types.ts'

/** Status inicial (spec 5.2): data futura ou crédito nascem `pending`; pix, débito e dinheiro, `paid`. */
export function initialStatus(date: ISODate, today: ISODate, method: PaymentMethod | null): 'paid' | 'pending' {
  if (date > today) return 'pending'
  return method?.kind === 'credit' ? 'pending' : 'paid'
}

/** Mês da fatura de uma compra no crédito; `null` para qualquer outra forma ou receita. */
export function statementMonthFor(date: ISODate, kind: Kind, method: PaymentMethod | null): MonthKey | null {
  if (kind !== 'expense' || method?.kind !== 'credit' || method.closingDay === null || method.dueDay === null) return null
  return statementFor(date, method.closingDay, method.dueDay).month
}
