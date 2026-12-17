import { describe, expect, it } from 'vitest'
import { APP_TZ, todayIn } from '@shared/dates.ts'
import { demoClock } from './demo-clock.ts'
import { SEED_TODAY } from './seed.ts'

describe('demoClock', () => {
  it('cai no dia dos dados de exemplo, em qualquer data real', () => {
    for (const iso of ['2026-12-17T15:00:00Z', '2027-03-01T02:30:00Z', '2026-11-19T12:00:00Z']) {
      const now = demoClock(() => Date.parse(iso))
      expect(todayIn(APP_TZ, now())).toBe(SEED_TODAY)
    }
  })

  it('anda junto com o relógio real', () => {
    let real = Date.parse('2026-12-17T15:00:00Z')
    const now = demoClock(() => real)
    const first = now().getTime()
    real += 90_000
    expect(now().getTime() - first).toBe(90_000)
  })
})
