import type { Cents, EntryOverrides, ISODate, Kind, ParsedEntry } from '@shared/types.ts'

/** Campos que não passam por /entries: aplicados com PATCH logo depois de salvar. */
export interface EntryExtras {
  note?: string
  status?: 'paid' | 'pending'
}

/** O lançamento como vai ser salvo: o leitor com as correções do usuário por cima. */
export interface EffectiveEntry {
  amountCents: Cents | null
  kind: Kind
  date: ISODate
  title: string
  categoryId: string | null
  paymentMethodId: string | null
  installments: { count: number; mode: 'total' | 'each' } | null
  suggestions: string[]
  confidence: ParsedEntry['confidence']
  /** A categoria foi escolhida pelo usuário (não é mais palpite). */
  categoryChosen: boolean
}

export function effectiveEntry(parsed: ParsedEntry, o: EntryOverrides): EffectiveEntry {
  return {
    amountCents: o.amountCents ?? parsed.amountCents,
    kind: o.kind ?? parsed.kind,
    date: o.date ?? parsed.date,
    title: o.title ?? parsed.title,
    categoryId: o.categoryId !== undefined ? o.categoryId : parsed.categoryId,
    paymentMethodId: o.paymentMethodId !== undefined ? o.paymentMethodId : parsed.paymentMethodId,
    installments: o.installments !== undefined ? o.installments : parsed.installments,
    suggestions: parsed.suggestions,
    confidence: parsed.confidence,
    categoryChosen: o.categoryId !== undefined,
  }
}

/** Valor da primeira parcela (a sobra de centavos vai para as primeiras). */
export function firstInstallmentCents(amount: Cents, inst: { count: number; mode: 'total' | 'each' }): Cents {
  return inst.mode === 'each' ? amount : Math.ceil(amount / inst.count)
}

export function totalCents(amount: Cents, inst: { count: number; mode: 'total' | 'each' } | null): Cents {
  return inst?.mode === 'each' ? amount * inst.count : amount
}
