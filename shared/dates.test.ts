import { describe, expect, it } from 'vitest'
import { addDays, addMonthsClamped, addMonthsToKey, clampDay, diffDays, monthKeyOf, monthName, todayIn, weekdayBefore } from './dates.ts'

describe('monthName, addMonthsToKey e diffDays', () => {
  it('nome do mês em português, minúsculo', () => {
    expect(monthName('2026-12')).toBe('dezembro')
    expect(monthName('2026-03')).toBe('março')
  })
  it('mês anterior e seguinte', () => {
    expect(addMonthsToKey('2026-01', -1)).toBe('2025-12')
    expect(addMonthsToKey('2026-12', 1)).toBe('2027-01')
  })
  it('diferença em dias entre datas', () => {
    expect(diffDays('2026-11-19', '2026-11-22')).toBe(3)
    expect(diffDays('2026-11-30', '2026-12-01')).toBe(1)
    expect(diffDays('2026-11-19', '2026-11-18')).toBe(-1)
  })
})

describe('todayIn', () => {
  it('23h30 no Brasil ainda é hoje (Review Focus 1)', () => {
    expect(todayIn('America/Sao_Paulo', new Date('2026-11-20T02:30:00Z'))).toBe('2026-11-19')
  })
  it('meia-noite e três no Brasil já é o dia seguinte', () => {
    expect(todayIn('America/Sao_Paulo', new Date('2026-11-20T03:03:00Z'))).toBe('2026-11-20')
  })
})

describe('monthKeyOf e clampDay', () => {
  it('monthKeyOf', () => {
    expect(monthKeyOf('2026-11-19')).toBe('2026-11')
  })
  it('clampDay usa o último dia quando o dia não existe', () => {
    expect(clampDay(2026, 2, 31)).toBe('2026-02-28')
    expect(clampDay(2024, 2, 30)).toBe('2024-02-29')
    expect(clampDay(2026, 4, 31)).toBe('2026-04-30')
    expect(clampDay(2026, 11, 5)).toBe('2026-11-05')
  })
})

describe('addMonthsClamped', () => {
  it('casos do plano', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonthsClamped('2026-01-31', 2, 31)).toBe('2026-03-31')
  })
  it('vira o ano e aceita negativos', () => {
    expect(addMonthsClamped('2026-11-19', 3)).toBe('2027-02-19')
    expect(addMonthsClamped('2026-01-15', -1)).toBe('2025-12-15')
    expect(addMonthsClamped('2026-03-31', -1)).toBe('2026-02-28')
  })
})

describe('weekdayBefore e addDays', () => {
  it('quinta → última segunda', () => {
    expect(weekdayBefore('2026-11-19', 1)).toBe('2026-11-16')
  })
  it('mesmo dia da semana volta uma semana', () => {
    expect(weekdayBefore('2026-11-19', 4)).toBe('2026-11-12')
  })
  it('somar dias atravessando mês, ano e bissexto', () => {
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
  })
})
