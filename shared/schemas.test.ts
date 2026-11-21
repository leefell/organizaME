import { describe, expect, it } from 'vitest'
import {
  centsSchema,
  entryBodySchema,
  isoDateSchema,
  monthKeySchema,
  paymentMethodCreateSchema,
  recurrenceCreateSchema,
  transactionCreateSchema,
} from './schemas.ts'

describe('primitivos', () => {
  it('centavos só aceitam inteiro positivo', () => {
    expect(centsSchema.safeParse(3200).success).toBe(true)
    expect(centsSchema.safeParse(32.5).success).toBe(false)
    expect(centsSchema.safeParse(0).success).toBe(false)
    expect(centsSchema.safeParse(-100).success).toBe(false)
  })

  it('data é YYYY-MM-DD real, sem hora', () => {
    expect(isoDateSchema.safeParse('2026-11-19').success).toBe(true)
    expect(isoDateSchema.safeParse('2024-02-29').success).toBe(true)
    expect(isoDateSchema.safeParse('2026-02-29').success).toBe(false)
    expect(isoDateSchema.safeParse('2026-11-31').success).toBe(false)
    expect(isoDateSchema.safeParse('2026-11-19T00:00:00Z').success).toBe(false)
    expect(isoDateSchema.safeParse('19/11/2026').success).toBe(false)
  })

  it('mês é YYYY-MM', () => {
    expect(monthKeySchema.safeParse('2026-11').success).toBe(true)
    expect(monthKeySchema.safeParse('2026-13').success).toBe(false)
    expect(monthKeySchema.safeParse('2026-1').success).toBe(false)
  })
})

describe('entradas', () => {
  it('lançamento exige texto e clientId e rejeita campos extras', () => {
    expect(entryBodySchema.safeParse({ text: '32 almoço', clientId: 'a1' }).success).toBe(true)
    expect(entryBodySchema.safeParse({ text: '   ', clientId: 'a1' }).success).toBe(false)
    expect(entryBodySchema.safeParse({ text: '32 almoço' }).success).toBe(false)
    expect(entryBodySchema.safeParse({ text: '32', clientId: 'a1', extra: 1 }).success).toBe(false)
    expect(
      entryBodySchema.safeParse({ text: '32', clientId: 'a1', overrides: { categoryId: null, amountCents: 3250 } }).success,
    ).toBe(true)
    expect(entryBodySchema.safeParse({ text: '32', clientId: 'a1', overrides: { amountCents: 32.5 } }).success).toBe(false)
  })

  it('override de parcelas aceita objeto ou null (forçar sem parcelas)', () => {
    const ok = (overrides: unknown) => entryBodySchema.safeParse({ text: '1200 tv', clientId: 'a1', overrides }).success
    expect(ok({ installments: { count: 10, mode: 'total' } })).toBe(true)
    expect(ok({ installments: null })).toBe(true)
    expect(ok({ installments: { count: 1, mode: 'total' } })).toBe(false)
    expect(ok({ installments: { count: 10, mode: 'cada' } })).toBe(false)
  })

  it('cartão de crédito exige fechamento e vencimento; outras formas não aceitam', () => {
    expect(paymentMethodCreateSchema.safeParse({ name: 'Nubank', kind: 'credit', closingDay: 28, dueDay: 5 }).success).toBe(true)
    expect(paymentMethodCreateSchema.safeParse({ name: 'Nubank', kind: 'credit', closingDay: 28 }).success).toBe(false)
    expect(paymentMethodCreateSchema.safeParse({ name: 'Pix', kind: 'pix' }).success).toBe(true)
    expect(paymentMethodCreateSchema.safeParse({ name: 'Pix', kind: 'pix', dueDay: 5 }).success).toBe(false)
  })

  it('recorrência não termina antes de começar', () => {
    const base = { title: 'Aluguel', amountCents: 150000, kind: 'expense', dayOfMonth: 5, startsOn: '2026-09-01' }
    expect(recurrenceCreateSchema.safeParse(base).success).toBe(true)
    expect(recurrenceCreateSchema.safeParse({ ...base, endsOn: '2026-08-31' }).success).toBe(false)
  })

  it('transação aplica defaults nulos', () => {
    const r = transactionCreateSchema.parse({ title: 'Uber', amountCents: 1840, kind: 'expense', date: '2026-11-18' })
    expect(r).toMatchObject({ categoryId: null, paymentMethodId: null, note: null })
    expect(r.status).toBeUndefined()
  })
})
