/**
 * Leitor do CSV de fatura do Nubank.
 *
 * Formato esperado (AINDA NÃO CONFIRMADO COM ARQUIVO REAL — ver docs/SPEC.md, "Formatos observados"):
 *   date,title,amount
 *   2026-11-03,Padaria Central,12.50
 *   2026-11-05,Loja X - Parcela 2/6,99.90
 *   2026-11-10,Pagamento recebido,-300.00
 *
 * - Colunas são localizadas pelo nome, então uma coluna extra (ex.: "category") não quebra a leitura.
 * - Valor com ponto decimal; positivo = débito, igual à convenção do domínio.
 * - Minimização: só date/title/amount são lidos. Qualquer outra coluna é descartada aqui.
 */

import { parseDotDecimalToCents } from './money.ts'
import {
  classifyKind,
  isValidIsoDate,
  normalizeDescription,
  parseInstallment,
  redactSensitive,
} from './normalize.ts'
import type { NormalizedLine, ParseError, ParseResult } from './types.ts'
import { tokenizeCsv } from './csv.ts'

const REQUIRED = ['date', 'title', 'amount'] as const

export function parseNubankCsv(text: string): ParseResult {
  const lines: NormalizedLine[] = []
  const errors: ParseError[] = []
  const result: ParseResult = { bank: 'nubank', lines, errors }

  const { records, unterminatedQuoteAt } = tokenizeCsv(text)
  if (unterminatedQuoteAt !== undefined) {
    errors.push({ sourceLine: unterminatedQuoteAt, reason: 'Aspas abertas e não fechadas.' })
  }

  const [header, ...rows] = records
  if (!header) {
    errors.push({ sourceLine: 1, reason: 'Arquivo vazio.' })
    return result
  }

  const columns = header.fields.map((f) => f.trim().toLowerCase())
  const index: Record<(typeof REQUIRED)[number], number> = {
    date: columns.indexOf('date'),
    title: columns.indexOf('title'),
    amount: columns.indexOf('amount'),
  }
  const missing = REQUIRED.filter((c) => index[c] === -1)
  if (missing.length > 0) {
    errors.push({
      sourceLine: header.line,
      reason: `Cabeçalho não reconhecido como fatura do Nubank. Faltam as colunas: ${missing.join(', ')}.`,
    })
    return result
  }
  const duplicated = REQUIRED.filter((c) => columns.indexOf(c) !== columns.lastIndexOf(c))
  if (duplicated.length > 0) {
    errors.push({
      sourceLine: header.line,
      reason: `Cabeçalho ambíguo: colunas repetidas (${duplicated.join(', ')}).`,
    })
    return result
  }

  for (const row of rows) {
    if (row.malformed) {
      errors.push({ sourceLine: row.line, reason: 'Texto depois de um campo entre aspas; a linha não é confiável.' })
      continue
    }
    if (row.fields.length !== columns.length) {
      errors.push({
        sourceLine: row.line,
        reason: `Esperava ${columns.length} colunas e encontrou ${row.fields.length}.`,
      })
      continue
    }

    const date = (row.fields[index.date] ?? '').trim()
    // Minimização: CPF ou número longo dentro da descrição é mascarado antes de chegar ao domínio.
    const description = redactSensitive((row.fields[index.title] ?? '').trim())
    const rawAmount = row.fields[index.amount] ?? ''

    if (!isValidIsoDate(date)) {
      errors.push({ sourceLine: row.line, reason: 'Data inválida; esperava o formato AAAA-MM-DD.' })
      continue
    }
    if (description === '') {
      errors.push({ sourceLine: row.line, reason: 'Descrição vazia.' })
      continue
    }
    const amountCents = parseDotDecimalToCents(rawAmount)
    if (amountCents === null) {
      errors.push({ sourceLine: row.line, reason: 'Valor inválido; esperava um número como 12.50 ou -19.99.' })
      continue
    }

    const line: NormalizedLine = {
      sourceLine: row.line,
      date,
      description,
      normalizedDescription: normalizeDescription(description),
      amountCents,
      kind: classifyKind(description, amountCents),
    }
    const installment = parseInstallment(description)
    if (installment) line.installment = installment
    lines.push(line)
  }

  return result
}

/**
 * Sugere o mês de referência a partir do nome do arquivo baixado do app
 * ("Nubank_2026-11-22.csv" -> "2026-11"). É só uma sugestão: o usuário confirma.
 */
export function suggestReferenceMonth(fileName: string): string | undefined {
  const match = /nubank_(\d{4})-(\d{2})-(\d{2})/i.exec(fileName)
  if (!match) return undefined
  const date = `${match[1]}-${match[2]}-${match[3]}`
  return isValidIsoDate(date) ? `${match[1]}-${match[2]}` : undefined
}
