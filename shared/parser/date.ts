import { addDays, clampDay, daysInMonth, parseISODate, toISODate, weekdayBefore } from '../dates.ts'
import type { ISODate } from '../types.ts'
import { useConnectorsBefore, type Tok } from './normalize.ts'

const WEEKDAYS: Record<string, number> = {
  domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6,
}
const RELATIVE: Record<string, number> = { hoje: 0, ontem: -1, anteontem: -2 }
/** "segunda parcela" é ordinal, não dia da semana. */
const NOT_A_WEEKDAY_BEFORE = new Set(['parcela', 'prestacao', 'via', 'vez'])

/**
 * Reconhece `hoje`, `ontem`, `anteontem`, dia da semana (a última ocorrência antes de hoje),
 * `dia 5` (no mês atual) e `5/12` ou `5/12/2027`. Devolve `null` se não houver data no texto.
 */
export function detectDate(toks: Tok[], today: ISODate): ISODate | null {
  const { year, month } = parseISODate(today)

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!
    if (t.used) continue
    const word = t.norm.replace(/-feira$/, '')
    let date: ISODate | null = null
    let last = i

    if (word in RELATIVE) {
      date = addDays(today, RELATIVE[word]!)
    } else if (word in WEEKDAYS && !NOT_A_WEEKDAY_BEFORE.has(toks[i + 1]?.norm ?? '')) {
      date = weekdayBefore(today, WEEKDAYS[word]!)
    } else if (word === 'dia') {
      const next = toks[i + 1]
      const day = next && !next.used && /^\d{1,2}$/.test(next.norm) ? Number(next.norm) : 0
      if (day >= 1 && day <= 31) {
        date = clampDay(year, month, day)
        last = i + 1
      }
    } else {
      const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(word)
      if (m) {
        const d = Number(m[1])
        const mo = Number(m[2])
        const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : year
        // Dia inexistente (31/11) usa o último dia do mês, como "dia 31".
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) date = toISODate(y, mo, Math.min(d, daysInMonth(y, mo)))
      }
    }

    if (date === null) continue
    for (let k = i; k <= last; k++) toks[k]!.used = true
    useConnectorsBefore(toks, i)
    return date
  }
  return null
}
