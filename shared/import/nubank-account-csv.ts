/**
 * Leitor do CSV do extrato da conta do Nubank (não é do card-statement-importer; foi escrito aqui).
 *
 * Formato:
 *   Data,Valor,Identificador,Descrição
 *   01/11/2026,-45.90,6a1f...,Compra no débito - Padaria Central
 *   05/11/2026,6500.00,6a20...,Transferência recebida pelo Pix - EMPRESA X - 00.000.000/0001-00 - ...
 *
 * - Valor com ponto decimal; negativo = saída da conta, positivo = entrada.
 * - Minimização: do texto do Pix fica só o nome da outra parte (CPF/CNPJ, banco, agência e conta caem).
 */

import { parseDotDecimalToCents } from './money.ts'
import { normalizeDescription, redactSensitive } from './normalize.ts'
import type { ParseError } from './types.ts'
import { tokenizeCsv } from './csv.ts'

export interface AccountLine {
  sourceLine: number
  /** "Identificador" do Nubank: único por movimentação. */
  id: string
  date: string
  /** Título curto ("Pix para Fulano", "Padaria Central"). */
  title: string
  /** Descrição original, já sem documentos. */
  description: string
  /** Com sinal do extrato: negativo = saída, positivo = entrada. */
  amountCents: number
  /** Pagamento da fatura do cartão (já entra pela fatura) ou aplicação/resgate (caixinha, RDB). */
  internal: 'bill-payment' | 'savings' | null
}

export interface AccountParseResult {
  lines: AccountLine[]
  errors: ParseError[]
}

const HEADER = ['data', 'valor', 'identificador', 'descricao'] as const

export function looksLikeNubankAccountCsv(text: string): boolean {
  const first = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
  const cols = first.split(',').map((c) => normalizeDescription(c))
  return HEADER.every((h) => cols.includes(h))
}

export function parseNubankAccountCsv(text: string): AccountParseResult {
  const lines: AccountLine[] = []
  const errors: ParseError[] = []
  const { records, unterminatedQuoteAt } = tokenizeCsv(text)
  if (unterminatedQuoteAt !== undefined) errors.push({ sourceLine: unterminatedQuoteAt, reason: 'Aspas abertas e não fechadas.' })

  const [header, ...rows] = records
  if (!header) {
    errors.push({ sourceLine: 1, reason: 'Arquivo vazio.' })
    return { lines, errors }
  }
  const columns = header.fields.map((f) => normalizeDescription(f))
  const idx = Object.fromEntries(HEADER.map((h) => [h, columns.indexOf(h)])) as Record<(typeof HEADER)[number], number>
  const missing = HEADER.filter((h) => idx[h] === -1)
  if (missing.length) {
    errors.push({ sourceLine: header.line, reason: `Cabeçalho não reconhecido como extrato do Nubank. Faltam: ${missing.join(', ')}.` })
    return { lines, errors }
  }

  for (const row of rows) {
    if (row.malformed || row.fields.length !== columns.length) {
      errors.push({ sourceLine: row.line, reason: `Esperava ${columns.length} colunas e encontrou ${row.fields.length}.` })
      continue
    }
    const date = brDateToIso((row.fields[idx.data] ?? '').trim())
    const amountCents = parseDotDecimalToCents(row.fields[idx.valor] ?? '')
    const description = redactSensitive((row.fields[idx.descricao] ?? '').trim())
    const id = (row.fields[idx.identificador] ?? '').trim()
    if (!date) {
      errors.push({ sourceLine: row.line, reason: 'Data inválida; esperava o formato DD/MM/AAAA.' })
      continue
    }
    if (amountCents === null || amountCents === 0) {
      errors.push({ sourceLine: row.line, reason: 'Valor inválido; esperava um número como 12.50 ou -19.99.' })
      continue
    }
    lines.push({
      sourceLine: row.line,
      id,
      date,
      title: accountTitle(description) || (amountCents < 0 ? 'Saída' : 'Entrada'),
      description,
      amountCents,
      internal: internalKind(description),
    })
  }
  return { lines, errors }
}

/** "Transferência enviada pelo Pix - FULANO DE TAL - •••.123.456-•• - BANCO" → "Pix para Fulano de Tal". */
export function accountTitle(description: string): string {
  const parts = description.split(' - ').map((p) => p.trim()).filter(Boolean)
  const head = normalizeDescription(parts[0] ?? '')
  const who = parts[1] ? titleCase(parts[1]) : ''
  if (head.startsWith('transferencia enviada') || head.startsWith('pix enviado')) return who ? `Pix para ${who}` : 'Pix enviado'
  if (head.startsWith('transferencia recebida') || head.startsWith('pix recebido')) return who ? `Pix de ${who}` : 'Pix recebido'
  if (head.startsWith('reembolso recebido')) return who ? `Reembolso de ${who}` : 'Reembolso'
  if (head.startsWith('compra no debito')) return parts[1] ?? 'Compra no débito'
  if (head.startsWith('pagamento de boleto')) return who ? `Boleto ${who}` : 'Boleto'
  return description
}

function internalKind(description: string): AccountLine['internal'] {
  const d = normalizeDescription(description)
  if (d.startsWith('pagamento de fatura')) return 'bill-payment'
  if (/^(aplicacao|resgate)\b/.test(d) || /\b(caixinha|rdb)\b/.test(d)) return 'savings'
  return null
}

function brDateToIso(s: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s)
  if (!m) return null
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null
  return `${m[3]}-${m[2]}-${m[1]}`
}

const LOWER = new Set(['de', 'da', 'do', 'dos', 'das', 'e'])

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => (i > 0 && LOWER.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}
