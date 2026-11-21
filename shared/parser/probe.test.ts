import { describe, expect, it } from 'vitest'
import { parseEntry } from './index.ts'
import { planContext } from './fixtures/plan-context.ts'
import type { ParsedEntry } from '../types.ts'

// Sondagem do Peneira (revisão A1–A3), com as regras decididas pelo Maestro:
// valor = número com decimal ou R$; senão o maior; "99" (palavra-chave) só vale sozinho;
// "Nx" no início seguido de palavra é quantidade; teto de R$ 21.474.836,47; "reais" e "paguei" saem do título.
type Row = [
  text: string,
  amountCents: number | null,
  kind: ParsedEntry['kind'],
  date: string,
  title: string,
  categoryId: string | null,
  confidence: ParsedEntry['confidence'],
  paymentMethodId: string | null,
  installments: ParsedEntry['installments'],
]

const T = '2026-11-19'
const rows: Row[] = [
  ['2 cafes 9', 900, 'expense', T, '2 cafes', null, 'none', 'pix', null],
  ['2 cafés 9', 900, 'expense', T, '2 cafés', null, 'none', 'pix', null],
  ['0,99 bala', 99, 'expense', T, 'Bala', null, 'none', 'pix', null],
  ['uber 18', 1800, 'expense', T, 'Uber', 'transporte', 'high', 'pix', null],
  ['99 18', 1800, 'expense', T, '99', 'transporte', 'high', 'pix', null],
  ['99 pop 18', 1800, 'expense', T, '99 pop', 'transporte', 'high', 'pix', null],
  ['iphone 15 5000', 500000, 'expense', T, 'Iphone 15', null, 'none', 'pix', null],
  ['pneu aro 15 300', 30000, 'expense', T, 'Pneu aro 15', null, 'none', 'pix', null],
  ['ALMOÇO 32', 3200, 'expense', T, 'ALMOÇO', 'comer-fora', 'high', 'pix', null],
  ['Almoco 32', 3200, 'expense', T, 'Almoco', 'comer-fora', 'high', 'pix', null],
  ['almoço 32,', 3200, 'expense', T, 'Almoço', 'comer-fora', 'high', 'pix', null],
  ['2x coxinha 12', 1200, 'expense', T, '2x coxinha', null, 'none', 'pix', null],
  ['coxinha 12 2x', 1200, 'expense', T, 'Coxinha', null, 'none', 'nubank', { count: 2, mode: 'total' }],
  ['99999999999 casa', null, 'expense', T, '99999999999 casa', 'casa', 'high', 'pix', null],
  ['30000000 casa', null, 'expense', T, '30000000 casa', 'casa', 'high', 'pix', null],
  ['1.000.000 casa', 100000000, 'expense', T, 'Casa', 'casa', 'high', 'pix', null],
  ['-50 estorno', 5000, 'expense', T, 'Estorno', null, 'none', 'pix', null],
  ['paguei salário diarista 300', 30000, 'expense', T, 'Salário diarista', null, 'none', 'pix', null],
  ['32 almoço nu', 3200, 'expense', T, 'Almoço', 'comer-fora', 'high', 'nubank', null],
  ['nu 32', 3200, 'expense', T, '', null, 'none', 'nubank', null],
  ['32 na segunda', 3200, 'expense', '2026-11-16', '', null, 'none', 'pix', null],
  ['segunda parcela 50', 5000, 'expense', T, 'Segunda parcela', null, 'none', 'pix', null],
  ['18 uber hoje', 1800, 'expense', T, 'Uber', 'transporte', 'high', 'pix', null],
  ['32 almoco dia 31', 3200, 'expense', '2026-11-30', 'Almoco', 'comer-fora', 'high', 'pix', null],
  ['32 almoco 31/11', 3200, 'expense', '2026-11-30', 'Almoco', 'comer-fora', 'high', 'pix', null],
  ['32 almoco 5/12', 3200, 'expense', '2026-12-05', 'Almoco', 'comer-fora', 'high', 'pix', null],
  ['R$ 32', 3200, 'expense', T, '', null, 'none', 'pix', null],
  ['r$32 almoço', 3200, 'expense', T, 'Almoço', 'comer-fora', 'high', 'pix', null],
  ['32reais almoço', 3200, 'expense', T, 'Almoço', 'comer-fora', 'high', 'pix', null],
  ['32 reais almoço', 3200, 'expense', T, 'Almoço', 'comer-fora', 'high', 'pix', null],
  ['0,05 tv 10x', 5, 'expense', T, 'Tv', null, 'none', 'pix', null],
  ['120 tv 10 x', 12000, 'expense', T, 'Tv', null, 'none', 'nubank', { count: 10, mode: 'total' }],
  ['uber 18.40', 1840, 'expense', T, 'Uber', 'transporte', 'high', 'pix', null],
  ['uber 18,4', 1840, 'expense', T, 'Uber', 'transporte', 'high', 'pix', null],
  ['1.5 cafe', 150, 'expense', T, 'Cafe', null, 'none', 'pix', null],
  ['1.50 cafe', 150, 'expense', T, 'Cafe', null, 'none', 'pix', null],
  ['cafe ,50', 50, 'expense', T, 'Cafe', null, 'none', 'pix', null],
  ['1,2k aluguel', 120000, 'expense', T, 'Aluguel', null, 'none', 'pix', null],
  ['mercado 1.234,56', 123456, 'expense', T, 'Mercado', 'mercado', 'high', 'pix', null],
  ['gasolina 200 dinheiro', 20000, 'expense', T, 'Gasolina', null, 'none', 'dinheiro', null],
  ['pao de queijo 9', 900, 'expense', T, 'Pao de queijo', 'mercado', 'low', 'pix', null],
  ['2 pães 9', 900, 'expense', T, '2 pães', null, 'none', 'pix', null],
  // Rodada 2: parcelas por extenso
  ['iphone 17 R$ 5.800 parcelado em 12 vezes', 580000, 'expense', T, 'Iphone 17', null, 'none', 'nubank', { count: 12, mode: 'total' }],
  ['tv 3000 parcelado 10x', 300000, 'expense', T, 'Tv', null, 'none', 'nubank', { count: 10, mode: 'total' }],
  ['sofá 2400 em 6 parcelas', 240000, 'expense', T, 'Sofá', null, 'none', 'nubank', { count: 6, mode: 'total' }],
  ['geladeira 3600 12 parcelas', 360000, 'expense', T, 'Geladeira', null, 'none', 'nubank', { count: 12, mode: 'total' }],
  ['notebook 4000 10x sem juros', 400000, 'expense', T, 'Notebook', null, 'none', 'nubank', { count: 10, mode: 'total' }],
]

describe('parseEntry: sondagem do Peneira (42 frases)', () => {
  it('tem as 42 frases + 5 da rodada 2', () => {
    expect(rows).toHaveLength(47)
  })

  it.each(rows)('%s', (text, amountCents, kind, date, title, categoryId, confidence, paymentMethodId, installments) => {
    expect(parseEntry(text, planContext)).toMatchObject({ amountCents, kind, date, title, categoryId, confidence, paymentMethodId, installments })
  })

  it('mais casos das regras do Maestro', () => {
    expect(parseEntry('32 almoço 2 pessoas', planContext)).toMatchObject({ amountCents: 3200, title: 'Almoço 2 pessoas' })
    expect(parseEntry('aluguel 1500 apto 302', planContext)).toMatchObject({ amountCents: 150000, title: 'Aluguel apto 302' })
    expect(parseEntry('2 cafés 9,50', planContext).amountCents).toBe(950)
    expect(parseEntry('R$ 9 2 cafés 15', planContext).amountCents).toBe(900)
  })
})
