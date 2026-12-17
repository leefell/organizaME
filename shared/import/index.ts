/**
 * Importação de extratos e faturas. Base portada do card-statement-importer (leitores da fatura do
 * Nubank em CSV e PDF, normalização, dinheiro e tokenizador CSV), mais o extrato da conta.
 * Tudo aqui é puro: o arquivo é lido no navegador e só os lançamentos escolhidos vão para a API.
 */

import { looksLikeNubankAccountCsv, parseNubankAccountCsv } from './nubank-account-csv.ts'
import { parseNubankCsv, suggestReferenceMonth } from './nubank-csv.ts'
import { looksLikeNubankInvoice, parseNubankPdfLines } from './nubank-pdf.ts'
import { accountRows, cardRows, type ImportRow } from './rows.ts'
import type { ParseError } from './types.ts'

export { FLAG_LABEL, type ImportFlag, type ImportRow } from './rows.ts'

export type ImportSource = 'nubank-card-csv' | 'nubank-card-pdf' | 'nubank-account-csv'

export interface ImportRead {
  source: ImportSource
  rows: ImportRow[]
  errors: ParseError[]
  /** Mês da fatura (AAAA-MM), quando o arquivo diz com confiança. Só para fatura de cartão. */
  statementMonth: string | null
}

export const SOURCE_LABEL: Record<ImportSource, string> = {
  'nubank-card-csv': 'Fatura do cartão Nubank (CSV)',
  'nubank-card-pdf': 'Fatura do cartão Nubank (PDF)',
  'nubank-account-csv': 'Extrato da conta Nubank (CSV)',
}

export const isCardSource = (s: ImportSource) => s !== 'nubank-account-csv'

/** CSV: decide entre fatura do cartão e extrato da conta pelo cabeçalho. */
export function readCsv(fileName: string, text: string): ImportRead {
  if (looksLikeNubankAccountCsv(text)) {
    const r = parseNubankAccountCsv(text)
    return { source: 'nubank-account-csv', rows: accountRows(r.lines), errors: r.errors, statementMonth: null }
  }
  const r = parseNubankCsv(text)
  return { source: 'nubank-card-csv', rows: cardRows(r.lines), errors: r.errors, statementMonth: suggestReferenceMonth(fileName) ?? null }
}

/** PDF: recebe as linhas de texto já extraídas (pdf.js no navegador). */
export function readPdfLines(lines: string[]): ImportRead {
  if (!looksLikeNubankInvoice(lines)) {
    return { source: 'nubank-card-pdf', rows: [], errors: [{ sourceLine: 0, reason: 'Este PDF não parece uma fatura do Nubank.' }], statementMonth: null }
  }
  const r = parseNubankPdfLines(lines)
  return { source: 'nubank-card-pdf', rows: cardRows(r.lines), errors: r.errors, statementMonth: r.referenceMonth ?? null }
}
