import { APP_TZ, diffDays, todayIn } from '@shared/dates.ts'
import { SEED_TODAY } from './seed.ts'

const DAY_MS = 86_400_000

/**
 * Relógio da demonstração: volta o calendário (em dias inteiros, no fuso do app) até o "hoje" dos
 * dados de exemplo e segue andando normalmente. Assim a tela "Hoje" e o mês sempre têm lançamentos,
 * em qualquer data real.
 */
export function demoClock(realNow: () => number = Date.now): () => Date {
  const offset = diffDays(todayIn(APP_TZ, new Date(realNow())), SEED_TODAY) * DAY_MS
  return () => new Date(realNow() + offset)
}
