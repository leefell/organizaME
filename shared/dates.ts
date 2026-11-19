import type { ISODate, MonthKey } from './types.ts'

// Toda a aritmética de datas trabalha sobre os números ano/mês/dia (ou em UTC puro),
// nunca no fuso local da máquina: uma data de lançamento é um dia do calendário, não um instante.

export const APP_TZ = 'America/Sao_Paulo'

const pad = (n: number, len = 2) => String(n).padStart(len, '0')

export function toISODate(year: number, month1: number, day: number): ISODate {
  return `${pad(year, 4)}-${pad(month1)}-${pad(day)}`
}

export function parseISODate(d: ISODate): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
  if (!m) throw new Error(`Data inválida: ${d}`)
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate()
}

/** "Hoje" no fuso informado, como `YYYY-MM-DD`. */
export function todayIn(tz: string, now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return toISODate(get('year'), get('month'), get('day'))
}

export function monthKeyOf(d: ISODate): MonthKey {
  return d.slice(0, 7)
}

/** Dia `day` do mês; se não existir (29–31), usa o último dia do mês. */
export function clampDay(year: number, month1: number, day: number): ISODate {
  return toISODate(year, month1, Math.min(day, daysInMonth(year, month1)))
}

/** Soma `n` meses. `anchorDay` (padrão: o dia de `d`) é o dia desejado, clampado no fim do mês. */
export function addMonthsClamped(d: ISODate, n: number, anchorDay?: number): ISODate {
  const { year, month, day } = parseISODate(d)
  const total = year * 12 + (month - 1) + n
  const y = Math.floor(total / 12)
  const m = total - y * 12 + 1
  return clampDay(y, m, anchorDay ?? day)
}

export function addDays(d: ISODate, n: number): ISODate {
  const { year, month, day } = parseISODate(d)
  const t = new Date(Date.UTC(year, month - 1, day + n))
  return toISODate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/** Dia da semana de uma data (0 = domingo). */
export function weekdayOf(d: ISODate): number {
  const { year, month, day } = parseISODate(d)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/** A última ocorrência do dia da semana estritamente antes de `today` (0 = domingo). */
export function weekdayBefore(today: ISODate, weekday0Sun: number): ISODate {
  const diff = (weekdayOf(today) - weekday0Sun + 7) % 7 || 7
  return addDays(today, -diff)
}

/** Dias de `from` até `to` (positivo se `to` é depois). */
export function diffDays(from: ISODate, to: ISODate): number {
  const a = parseISODate(from)
  const b = parseISODate(to)
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000)
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** Nome do mês em português, minúsculo ("dezembro"). */
export function monthName(month: MonthKey): string {
  return MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month
}

/** Mês anterior/seguinte de uma `MonthKey`. */
export function addMonthsToKey(month: MonthKey, n: number): MonthKey {
  return monthKeyOf(addMonthsClamped(`${month}-01`, n))
}
