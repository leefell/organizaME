/**
 * Leitor do PDF da fatura do Nubank (fatura fechada), a partir das linhas de texto extraídas.
 * Layout observado numa fatura real (ver docs/SPEC.md, "Formatos observados"):
 *
 *   TRANSAÇÕES DE 15 OUT A 15 NOV
 *   <Nome do titular> R$ 270,64                  <- cabeçalho do titular: descartado
 *   15 OUT •••• 1234 Loja X - Parcela 7/10 R$ 52,31
 *   18 OUT Estorno de "Loja Y"                   <- valor pode vir na mesma linha ou depois
 *   Estorno referente a compra em Loja Y, de valor R$ 19,99,
 *   realizada em 09 de Outubro de 2026
 *   −R$ 19,99
 *   07 NOV Loja via NuPay R$ 12,90               <- sem final de cartão
 *   Pagamentos -R$ 318,34
 *   15 OUT Pagamento em 15 OUT −R$ 157,77
 *
 * - O ano não aparece na linha: vem da data de vencimento ("FATURA 23 NOV 2026"). Mês da compra
 *   maior que o do vencimento é do ano anterior (fatura de janeiro com compra de dezembro).
 * - Minimização: só a data, a descrição, o final do cartão e o valor de cada lançamento são lidos.
 *   Nome do titular, limites e resumo das outras páginas nunca chegam ao domínio.
 * - `sourceLine` é a posição do lançamento na fatura (1, 2, 3...), base do ID estável.
 */

import { parseBrlToCents } from './money.ts'
import { classifyKind, normalizeDescription, parseInstallment, redactSensitive } from './normalize.ts'
import type { NormalizedLine, ParseError, ParseResult } from './types.ts'

const MONTHS: Record<string, number> = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 }
const MONTH_RE = '(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)'

const TX_START = new RegExp(`^(\\d{2}) ${MONTH_RE}\\b\\s*(.*)$`)
const DUE_DATE = new RegExp(`(?:FATURA|vencimento:?)\\s+(\\d{2}) ${MONTH_RE} (\\d{4})`, 'i')
const SECTION_START = /^TRANSA[ÇC][ÕO]ES\b/i
const CARD = /^[•·.*]{2,}\s*(\d{4})\s+/
/** Valor no fim da linha: "R$ 52,31", "−R$ 19,99", "-R$ 5,90". */
const AMOUNT_AT_END = /\s*([−-]?\s?R\$\s?(?:\d{1,3}(?:\.\d{3})*|\d+),\d{2})$/
/** Linhas que encerram um lançamento sem fazer parte dele. */
const BLOCK_BREAK = /^(Pagamentos\b|Em cumprimento|Como assegurado|\d+ de \d+$)/

export interface NubankPdfResult extends ParseResult {
  /** AAAA-MM do vencimento, quando encontrado. */
  referenceMonth?: string
}

/** O texto parece uma fatura do Nubank? */
export function looksLikeNubankInvoice(lines: string[]): boolean {
  const text = lines.join('\n')
  return /Nu Pagamentos S\.A\./i.test(text) && lines.some((l) => SECTION_START.test(l))
}

export function parseNubankPdfLines(lines: string[]): NubankPdfResult {
  const out: NormalizedLine[] = []
  const errors: ParseError[] = []
  const result: NubankPdfResult = { bank: 'nubank', lines: out, errors }

  const due = lines.map((l) => DUE_DATE.exec(l)).find(Boolean)
  if (!due) {
    errors.push({ sourceLine: 0, reason: 'Não encontrei a data de vencimento da fatura para saber o ano das compras.' })
    return result
  }
  const dueMonth = MONTHS[due[2]!.toUpperCase()]!
  const dueYear = Number(due[3])
  result.referenceMonth = `${dueYear}-${String(dueMonth).padStart(2, '0')}`

  const start = lines.findIndex((l) => SECTION_START.test(l))
  if (start === -1) {
    errors.push({ sourceLine: 0, reason: 'Não encontrei a seção de transações.' })
    return result
  }

  // Agrupa em blocos: cada bloco começa numa linha "DD MMM ..." e vai até o próximo.
  // Texto fora de um bloco (cabeçalho do titular, rodapé, avisos) é descartado.
  const blocks: string[][] = []
  let current: string[] | null = null
  for (const line of lines.slice(start + 1)) {
    if (TX_START.test(line)) blocks.push((current = [line]))
    else if (BLOCK_BREAK.test(line)) current = null
    else current?.push(line)
  }

  let position = 0
  for (const block of blocks) {
    const [first, ...rest] = block
    if (!first) continue
    position++
    const m = TX_START.exec(first)!
    const day = Number(m[1])
    const month = MONTHS[m[2]!]!
    const year = month > dueMonth ? dueYear - 1 : dueYear
    let body = m[3] ?? ''

    // Valor: no fim da primeira linha ou numa linha seguinte que termina com um valor.
    let rawAmount: string | undefined
    const inline = AMOUNT_AT_END.exec(body)
    if (inline) {
      rawAmount = inline[1]
      body = body.slice(0, inline.index)
    } else {
      for (const r of rest) {
        const hit = AMOUNT_AT_END.exec(r)
        if (hit) {
          rawAmount = hit[1]
          break
        }
      }
    }

    let cardLast4: string | undefined
    const card = CARD.exec(body)
    if (card) {
      cardLast4 = card[1]
      body = body.slice(card[0].length)
    }
    const description = redactSensitive(body.trim())
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const amountCents = rawAmount ? parseBrlToCents(rawAmount.replace(/\s/g, ' ')) : null

    if (!description) {
      errors.push({ sourceLine: position, reason: 'Lançamento sem descrição.' })
      continue
    }
    if (amountCents === null) {
      errors.push({ sourceLine: position, reason: 'Não encontrei o valor deste lançamento.' })
      continue
    }

    const line: NormalizedLine = {
      sourceLine: position,
      date,
      description,
      normalizedDescription: normalizeDescription(description),
      amountCents,
      kind: classifyKind(description, amountCents),
    }
    const installment = parseInstallment(description)
    if (installment) line.installment = installment
    if (cardLast4) line.cardLast4 = cardLast4
    out.push(line)
  }

  return result
}
