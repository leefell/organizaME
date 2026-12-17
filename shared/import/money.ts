/**
 * Conversão de texto para centavos inteiros, sem passar por ponto flutuante.
 * Retorna null quando o texto não é um valor válido.
 */

/** Valor com ponto decimal, como no CSV do Nubank: "52.31", "-19.99", "1200", "0.5". */
export function parseDotDecimalToCents(raw: string): number | null {
  const text = raw.trim()
  const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) return null
  const [, sign, intPart, fracPart = ''] = match
  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) return null
  return sign && cents !== 0 ? -cents : cents
}

/**
 * Valor em formato brasileiro: "R$ 1.234,56", "−R$ 19,99", "-R$ 5,90", "57,00".
 * Aceita o sinal de menos tipográfico (U+2212), usado no PDF do Nubank.
 */
export function parseBrlToCents(raw: string): number | null {
  const text = raw.trim().replace(/−/g, '-').replace(/\s+/g, ' ')
  const match = /^(-)?\s?(?:R\$\s?)?(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})$/.exec(text)
  if (!match) return null
  const [, sign, intPart = '', fracPart = ''] = match
  const cents = Number(intPart.replace(/\./g, '')) * 100 + Number(fracPart)
  if (!Number.isSafeInteger(cents)) return null
  return sign && cents !== 0 ? -cents : cents
}

/** Formata centavos como "R$ 1.234,56" / "-R$ 19,99". */
export function formatBrl(cents: number): string {
  const abs = Math.abs(cents)
  const intPart = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const frac = String(abs % 100).padStart(2, '0')
  return `${cents < 0 ? '-' : ''}R$ ${intPart},${frac}`
}
