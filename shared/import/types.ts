/**
 * Tipos do domínio. Ver docs/contracts.md.
 *
 * Convenção de sinal: amountCents > 0 é débito (compra, tarifa);
 * amountCents < 0 é crédito (estorno, pagamento).
 */

export type TransactionKind = 'compra' | 'estorno' | 'pagamento' | 'tarifa' | 'desconhecido'

export type BankId = 'nubank'

export interface Installment {
  /** Número da parcela cobrada neste ciclo (1-based). */
  n: number
  total: number
}

export interface NormalizedLine {
  /** Linha no arquivo de origem (1-based, contando o cabeçalho). */
  sourceLine: number
  /** Data civil ISO, AAAA-MM-DD. */
  date: string
  description: string
  /** Descrição normalizada para comparação (sem acento, minúscula, espaços colapsados). */
  normalizedDescription: string
  amountCents: number
  kind: TransactionKind
  installment?: Installment
  /** Só os 4 últimos dígitos, quando o arquivo traz. */
  cardLast4?: string
}

export interface ParseError {
  sourceLine: number
  reason: string
}

export interface ParseResult {
  bank: BankId
  lines: NormalizedLine[]
  errors: ParseError[]
}

export interface ExistingExpense {
  id: string
  date: string
  description: string
  amountCents: number
  card?: string
}
