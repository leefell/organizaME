import type { Installment, TransactionKind } from './types.ts'

/** Descrição para comparação: sem acento, minúscula, só letras/dígitos separados por um espaço. */
export function normalizeDescription(description: string): string {
  return description
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const INSTALLMENT_RE = /\bparcela\s+(\d{1,3})\s*\/\s*(\d{1,3})\b/i

/** Extrai "Parcela 2/6" do título. Ignora combinações inválidas (0/6, 7/6). */
export function parseInstallment(description: string): Installment | undefined {
  const match = INSTALLMENT_RE.exec(description)
  if (!match) return undefined
  const n = Number(match[1])
  const total = Number(match[2])
  if (n < 1 || total < 1 || n > total) return undefined
  return { n, total }
}

export const REDACTED = '[removido]'

/**
 * Mascara sequências que podem ser dado pessoal dentro de um texto livre (descrição):
 * CPF formatado (000.000.000-00), CNPJ formatado e qualquer sequência de 11+ dígitos,
 * com ou sem espaços, pontos ou hífens entre eles (CPF sem pontuação, número de cartão).
 * Descrições legítimas de fatura não têm sequências tão longas de dígitos.
 */
export function redactSensitive(text: string): string {
  return text
    .replace(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g, REDACTED)
    .replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g, REDACTED)
    .replace(/\d(?:[ .-]?\d){10,}/g, REDACTED)
}

const PAYMENT_RE = /^(pagamento recebido|pagamento em|pagamento de fatura)\b/
const REFUND_RE = /^estorno\b/
const FEE_RE = /^(iof\b|juros\b|multa\b|mora\b|encargos?\b|anuidade\b|tarifa\b)/

/**
 * Classifica um lançamento a partir da descrição e do valor (já na convenção do domínio).
 * Quando a informação não é confiável, retorna 'desconhecido', que exige revisão.
 */
export function classifyKind(description: string, amountCents: number): TransactionKind {
  const normalized = normalizeDescription(description)
  if (amountCents === 0) return 'desconhecido'

  if (PAYMENT_RE.test(normalized)) return amountCents < 0 ? 'pagamento' : 'desconhecido'
  if (REFUND_RE.test(normalized)) return amountCents < 0 ? 'estorno' : 'desconhecido'
  if (FEE_RE.test(normalized)) return amountCents > 0 ? 'tarifa' : 'desconhecido'

  return amountCents > 0 ? 'compra' : 'desconhecido'
}

/** Valida uma data civil ISO (AAAA-MM-DD), rejeitando 2026-02-30 etc. */
export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  // Ano mínimo evita a interpretação de 0–99 como 1900–1999 pelo Date.UTC.
  if (y < 1900 || m < 1 || m > 12 || d < 1) return false
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return d <= daysInMonth
}
