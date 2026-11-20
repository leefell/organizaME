import { parseAmount } from '../money.ts'
import { CONNECTORS, type Tok } from './normalize.ts'

export type InstallmentsMatch = { count: number; mode: 'total' | 'each' } | null

const MAX_INSTALLMENTS = 99
/** Palavra depois do número que indica parcelas: "10 vezes", "12 parcelas", "10 x". */
const UNIT_WORDS = new Set(['x', 'vez', 'vezes', 'parcela', 'parcelas'])
/** Palavras antes das parcelas que saem do título: "parcelado em 12 vezes". */
const LEAD_WORDS = new Set([...CONNECTORS, 'parcelado', 'parcelada', 'parcelados', 'parceladas'])

/**
 * Reconhece `10x`, `10 x`, `10 vezes`, `em 10 vezes`, `parcelado em 12 vezes`, `parcelado 12x`,
 * `em 6 parcelas`, `12 parcelas` e `10x sem juros`. Seguido de `de <valor>` ("10x de 120"), o valor é de
 * **cada** parcela; senão é o **total**. `1x` é consumido mas não é parcelamento.
 */
export function detectInstallments(toks: Tok[]): InstallmentsMatch {
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!
    if (t.used) continue
    let count: number | null = null
    let last = i

    const glued = /^(\d{1,3})x$/.exec(t.norm)
    if (glued) {
      count = Number(glued[1])
    } else if (/^\d{1,3}$/.test(t.norm)) {
      const next = toks[i + 1]
      if (next && !next.used && UNIT_WORDS.has(next.norm)) {
        count = Number(t.norm)
        last = i + 1
      }
    }
    if (count === null) continue

    // "2x coxinha 12": no início do texto e seguido de palavra comum, é quantidade e fica no título.
    const after = toks[last + 1]
    if (i === 0 && glued && after && !after.used && after.norm !== 'de' && parseAmount(after.norm) === null) continue

    for (let k = i; k <= last; k++) toks[k]!.used = true
    for (let k = i - 1; k >= 0 && !toks[k]!.used && LEAD_WORDS.has(toks[k]!.norm); k--) toks[k]!.used = true

    // "sem juros" depois das parcelas
    const sem = toks[last + 1]
    const juros = toks[last + 2]
    if (sem && !sem.used && sem.norm === 'sem' && juros && !juros.used && juros.norm === 'juros') {
      sem.used = juros.used = true
      last += 2
    }

    let mode: 'total' | 'each' = 'total'
    const de = toks[last + 1]
    const value = toks[last + 2]
    if (de && !de.used && de.norm === 'de' && value && !value.used && parseAmount(value.norm) !== null) {
      de.used = true
      mode = 'each'
    }
    return count >= 2 && count <= MAX_INSTALLMENTS ? { count, mode } : null
  }
  return null
}
