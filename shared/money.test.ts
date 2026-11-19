import { describe, expect, it } from 'vitest'
import { MAX_CENTS, formatBRL, parseAmount } from './money.ts'

describe('formatBRL', () => {
  it('formata centavos em reais com milhar e vírgula', () => {
    expect(formatBRL(128400)).toBe('R$ 1.284,00')
    expect(formatBRL(3250)).toBe('R$ 32,50')
    expect(formatBRL(5)).toBe('R$ 0,05')
    expect(formatBRL(0)).toBe('R$ 0,00')
    expect(formatBRL(123456789)).toBe('R$ 1.234.567,89')
  })

  it('esconde centavos zerados quando pedido', () => {
    expect(formatBRL(128400, { hideZeroCents: true })).toBe('R$ 1.284')
    expect(formatBRL(1840, { hideZeroCents: true })).toBe('R$ 18,40')
  })

  it('negativos e sinal explícito', () => {
    expect(formatBRL(-3200)).toBe('-R$ 32,00')
    expect(formatBRL(3200, { sign: true })).toBe('+R$ 32,00')
    expect(formatBRL(-3200, { sign: true })).toBe('-R$ 32,00')
    expect(formatBRL(0, { sign: true })).toBe('R$ 0,00')
  })
})

describe('parseAmount', () => {
  it('casos do plano', () => {
    expect(parseAmount('32')).toBe(3200)
    expect(parseAmount('32,50')).toBe(3250)
    expect(parseAmount('32.50')).toBe(3250)
    expect(parseAmount('1.200')).toBe(120000)
    expect(parseAmount('1.200,50')).toBe(120050)
    expect(parseAmount('1,2k')).toBe(120000)
    expect(parseAmount('R$32')).toBe(3200)
    expect(parseAmount('abc')).toBeNull()
  })

  it('outras formas comuns', () => {
    expect(parseAmount('R$ 1.200,50')).toBe(120050)
    expect(parseAmount('18,4')).toBe(1840)
    expect(parseAmount('2k')).toBe(200000)
    expect(parseAmount('1.234.567,89')).toBe(123456789)
    expect(parseAmount('0,99')).toBe(99)
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('12,345,6')).toBeNull()
    expect(parseAmount('1.2.3')).toBeNull()
  })

  it('teto: o maior integer do Postgres', () => {
    expect(MAX_CENTS).toBe(2147483647)
    expect(parseAmount('21474836,47')).toBe(2147483647)
    expect(parseAmount('21474836,48')).toBeNull()
    expect(parseAmount('99999999999')).toBeNull()
  })
})
