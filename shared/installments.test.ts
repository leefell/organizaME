import { describe, expect, it } from 'vitest'
import { splitInstallments } from './installments.ts'

describe('splitInstallments', () => {
  it('sobra de centavos vai para as primeiras e datas clampam no fim do mês', () => {
    const p = splitInstallments(10000, 3, '2026-01-31')
    expect(p.map((x) => x.amountCents)).toEqual([3334, 3333, 3333])
    expect(p.map((x) => x.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
    expect(p.map((x) => x.number)).toEqual([1, 2, 3])
  })
  it('a soma sempre fecha o total', () => {
    expect(splitInstallments(120000, 10, '2026-11-19').reduce((s, x) => s + x.amountCents, 0)).toBe(120000)
    expect(splitInstallments(100, 7, '2026-11-19').reduce((s, x) => s + x.amountCents, 0)).toBe(100)
  })
  it('rejeita entrada inválida', () => {
    expect(() => splitInstallments(1000, 0, '2026-11-19')).toThrow()
    expect(() => splitInstallments(5, 10, '2026-11-19')).toThrow()
    expect(() => splitInstallments(10.5, 2, '2026-11-19')).toThrow()
  })
})
