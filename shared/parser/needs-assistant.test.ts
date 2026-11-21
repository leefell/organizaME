import { describe, expect, it } from 'vitest'
import { needsAssistant, parseEntry } from './index.ts'
import { planContext } from './fixtures/plan-context.ts'

const check = (text: string) => needsAssistant(text, parseEntry(text, planContext))

describe('needsAssistant', () => {
  it.each([
    ['32 almoço', false],
    ['mercado 250 segunda', false],
    ['almoço', true], // sem valor
    ['45 coisa estranha', false], // sem categoria salva direto
    ['1200 tv 10x nubank', false],
    ['32 almoço pessoal trabalho aniversario', true], // ≥ 4 palavras sobrando
    ['ajusta a fatura do nubank de dezembro para 1430', true],
    ['quanto gastei com mercado esse mês', true],
    ['o que vence amanhã', true],
    ['gastei muito em novembro?', true],
  ])('%s → %s', (text, expected) => {
    expect(check(text)).toBe(expected)
  })
})
