import { createContext, useContext } from 'react'
import { APP_TZ, monthKeyOf, todayIn } from '@shared/dates.ts'
import type { ISODate, MonthKey } from '@shared/types.ts'

/** Relógio do app. Testes e o mock trocam por uma data fixa. */
export const ClockContext = createContext<() => Date>(() => new Date())

export function useNow(): () => Date {
  return useContext(ClockContext)
}

/** "Hoje" em America/Sao_Paulo, nunca em UTC. */
export function useToday(): ISODate {
  const now = useNow()
  return todayIn(APP_TZ, now())
}

export function useCurrentMonth(): MonthKey {
  return monthKeyOf(useToday())
}
