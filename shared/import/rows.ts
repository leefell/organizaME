/**
 * Ponte entre os leitores (linhas normalizadas do arquivo) e os lançamentos do organizaME.
 *
 * Regras herdadas do card-statement-importer (docs/SPEC.md de lá):
 * - Compra entra marcada. Estorno entra marcado como crédito que reduz a fatura.
 * - Pagamento da fatura nunca entra (ele não é gasto nem ganho).
 * - Tarifa (IOF, juros, multa, anuidade) e tipo desconhecido vêm desmarcados e exigem escolha.
 * - Parcela vale o que foi cobrado no ciclo: entra uma só, com "(2/6)" no título, sem gerar as próximas.
 * - Linhas idênticas no mesmo arquivo são lançamentos distintos.
 *
 * A chave de cada linha (vira o `clientId`) usa data, valor e descrição normalizada, mais a ordem
 * entre linhas iguais. Assim, um novo retrato da fatura em aberto não duplica o que já entrou.
 */

import type { Kind } from '../types.ts'
import type { AccountLine } from './nubank-account-csv.ts'
import { normalizeDescription } from './normalize.ts'
import type { NormalizedLine, TransactionKind } from './types.ts'

export type ImportFlag = 'payment' | 'fee' | 'unknown' | 'bill-payment' | 'savings'

export interface ImportRow {
  key: string
  date: string
  title: string
  /** Sempre positivo; o sentido está em `kind`. */
  amountCents: number
  kind: Kind
  /** Crédito na fatura (estorno): receita que reduz o total do cartão. */
  adjustment: boolean
  installment: { n: number; total: number } | null
  /** Marcada por padrão na prévia. */
  selected: boolean
  /** Pode ser importada (pagamento de fatura no cartão não pode). */
  importable: boolean
  /** Por que a linha merece atenção. */
  flag: ImportFlag | null
  /** Descrição como veio no arquivo. */
  original: string
  /** Final do cartão, quando o arquivo traz (PDF). */
  cardLast4: string | null
}

export const FLAG_LABEL: Record<ImportFlag, string> = {
  payment: 'Pagamento da fatura',
  fee: 'Tarifa',
  unknown: 'Revisar',
  'bill-payment': 'Pagamento de fatura',
  savings: 'Caixinha',
}

const TITLE_MAX = 120
const INSTALLMENT_SUFFIX = /\s*-?\s*parcela\s+\d{1,3}\s*\/\s*\d{1,3}\s*$/i

/** Linhas da fatura do cartão (CSV ou PDF) → linhas de importação. */
export function cardRows(lines: NormalizedLine[]): ImportRow[] {
  const seen = new Map<string, number>()
  return lines.map((l) => {
    const fingerprint = `${l.date}|${l.amountCents}|${l.normalizedDescription.replace(/\s*nupay$/, '')}`
    const n = (seen.get(fingerprint) ?? 0) + 1
    seen.set(fingerprint, n)

    const credit = l.amountCents < 0
    const base = l.installment ? l.description.replace(INSTALLMENT_SUFFIX, '').trim() : l.description
    const title = l.installment ? `${base} (${l.installment.n}/${l.installment.total})` : base
    const { selected, importable, flag } = CARD_RULES[l.kind]
    return {
      key: `nu-cartao:${hash(`${fingerprint}|${n}`)}`,
      date: l.date,
      title: clip(title),
      amountCents: Math.abs(l.amountCents),
      kind: credit ? 'income' : 'expense',
      adjustment: credit,
      installment: l.installment ?? null,
      selected,
      importable,
      flag,
      original: l.description,
      cardLast4: l.cardLast4 ?? null,
    }
  })
}

const CARD_RULES: Record<TransactionKind, Pick<ImportRow, 'selected' | 'importable' | 'flag'>> = {
  compra: { selected: true, importable: true, flag: null },
  estorno: { selected: true, importable: true, flag: null },
  pagamento: { selected: false, importable: false, flag: 'payment' },
  tarifa: { selected: false, importable: true, flag: 'fee' },
  desconhecido: { selected: false, importable: true, flag: 'unknown' },
}

/** Linhas do extrato da conta → linhas de importação (gastos e ganhos). */
export function accountRows(lines: AccountLine[]): ImportRow[] {
  return lines.map((l) => ({
    key: `nu-conta:${l.id || hash(`${l.date}|${l.amountCents}|${normalizeDescription(l.description)}|${l.sourceLine}`)}`,
    date: l.date,
    title: clip(l.title),
    amountCents: Math.abs(l.amountCents),
    kind: l.amountCents < 0 ? 'expense' : 'income',
    adjustment: false,
    installment: null,
    selected: l.internal === null,
    importable: true,
    flag: l.internal,
    original: l.description,
    cardLast4: null,
  }))
}

function clip(s: string): string {
  return s.length > TITLE_MAX ? `${s.slice(0, TITLE_MAX - 1).trimEnd()}…` : s
}

/** cyrb53: hash curto e estável (não criptográfico), só para a chave da linha. */
function hash(str: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}
