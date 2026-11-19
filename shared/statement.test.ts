import { describe, expect, it } from 'vitest'
import { statementFor } from './statement.ts'

describe('statementFor', () => {
  it('casos do plano', () => {
    expect(statementFor('2026-11-19', 28, 5)).toEqual({ month: '2026-12', closingDate: '2026-11-28', dueDate: '2026-12-05' })
    expect(statementFor('2026-11-28', 28, 5).month).toBe('2026-12')
    expect(statementFor('2026-11-29', 28, 5)).toEqual({ month: '2027-01', closingDate: '2026-12-28', dueDate: '2027-01-05' })
    expect(statementFor('2026-02-20', 31, 10).closingDate).toBe('2026-02-28')
    expect(statementFor('2026-11-05', 10, 20)).toEqual({ month: '2026-11', closingDate: '2026-11-10', dueDate: '2026-11-20' })
  })
  it('vencimento no mesmo dia do fechamento vai para o mês seguinte', () => {
    expect(statementFor('2026-11-01', 10, 10)).toEqual({ month: '2026-12', closingDate: '2026-11-10', dueDate: '2026-12-10' })
  })
  it('vencimento em dia inexistente usa o último dia do mês', () => {
    expect(statementFor('2027-01-20', 25, 31).dueDate).toBe('2027-01-31')
    expect(statementFor('2027-01-30', 25, 31)).toEqual({ month: '2027-02', closingDate: '2027-02-25', dueDate: '2027-02-28' })
  })
})
