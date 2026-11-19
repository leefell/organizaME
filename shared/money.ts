import type { Cents } from './types.ts'

/** Formata centavos como `R$ 1.284,00`. Usa só aritmética inteira (sem Intl, sem espaço não separável). */
export function formatBRL(cents: Cents, opts: { hideZeroCents?: boolean; sign?: boolean } = {}): string {
  if (!Number.isInteger(cents)) throw new Error(`formatBRL espera centavos inteiros, recebeu ${cents}`)
  const abs = Math.abs(cents)
  const reais = Math.floor(abs / 100)
  const rest = abs % 100
  const intPart = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const body = opts.hideZeroCents && rest === 0 ? `R$ ${intPart}` : `R$ ${intPart},${String(rest).padStart(2, '0')}`
  if (cents < 0) return `-${body}`
  if (opts.sign && cents > 0) return `+${body}`
  return body
}

/** Maior valor aceito: o teto da coluna `integer` do Postgres (R$ 21.474.836,47). */
export const MAX_CENTS = 2_147_483_647

const toCents = (intDigits: string, decimals = ''): number => Number(intDigits) * 100 + Number(decimals.padEnd(2, '0') || '0')

/**
 * Converte um valor escrito em português para centavos.
 * Aceita `32`, `32,50`, `32.50`, `1.200`, `1.200,50`, `1,2k`, `R$32`. Devolve `null` se não for um valor.
 */
export function parseAmount(input: string): Cents | null {
  const cents = parseAmountRaw(input)
  return cents !== null && cents <= MAX_CENTS ? cents : null
}

function parseAmountRaw(input: string): Cents | null {
  const s = input.trim().replace(/^r\$\s*/i, '').toLowerCase()
  if (s === '') return null

  // 1,2k · 2k · 1.5k
  let m = /^(\d+)(?:[.,](\d{1,2}))?k$/.exec(s)
  if (m) return toCents(m[1]!, m[2]) * 1000

  // 1.200 · 1.234.567,89 · 32 · 32,50 (ponto = milhar, vírgula = decimal)
  m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s)
  if (m) return toCents(m[1]!.replace(/\./g, ''), m[2])

  // ,50 (só centavos)
  m = /^,(\d{1,2})$/.exec(s)
  if (m) return toCents('0', m[1])

  // 32.50 · 32.5 (ponto como decimal quando seguido de 1 ou 2 dígitos)
  m = /^(\d+)\.(\d{1,2})$/.exec(s)
  if (m) return toCents(m[1]!, m[2])

  return null
}
