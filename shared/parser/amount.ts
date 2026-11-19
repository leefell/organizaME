import { parseAmount } from '../money.ts'
import type { Cents } from '../types.ts'
import type { Tok } from './normalize.ts'

const REAIS = new Set(['real', 'reais'])

interface Candidate {
  index: number
  cents: Cents
  /** Tem parte decimal ("32,50", "18.4") ou prefixo R$: sinal claro de que é dinheiro. */
  marked: boolean
  /** O número é palavra-chave de categoria ou apelido de forma de pagamento ("99"). */
  keyword: boolean
}

/**
 * Escolhe o valor entre os números ainda livres (datas e parcelas já foram consumidas):
 * 1. números que são palavra-chave ("99") só valem se não houver outro número;
 * 2. vence o primeiro com decimal ou R$; senão, o **maior**. Os demais ficam no título.
 * Consome também um `R$` solto antes e um `reais`/`real` depois.
 */
export function detectAmount(toks: Tok[], keywords: Set<string>): Cents | null {
  const candidates: Candidate[] = []
  toks.forEach((t, index) => {
    if (t.used) return
    const text = t.norm.replace(/reais?$/, '')
    const cents = parseAmount(text)
    if (cents === null || cents <= 0) return
    const prev = toks[index - 1]
    const marked = /[.,]\d{1,2}$/.test(text) || /^r\$/.test(text) || (prev?.norm === 'r$' && !prev.used)
    candidates.push({ index, cents, marked, keyword: keywords.has(t.norm) })
  })

  const plain = candidates.filter((c) => !c.keyword)
  const pool = plain.length > 0 ? plain : candidates
  const chosen = pool.find((c) => c.marked) ?? pool.reduce<Candidate | undefined>((best, c) => (!best || c.cents > best.cents ? c : best), undefined)
  if (!chosen) return null

  toks[chosen.index]!.used = true
  const prev = toks[chosen.index - 1]
  if (prev && !prev.used && prev.norm === 'r$') prev.used = true
  const next = toks[chosen.index + 1]
  if (next && !next.used && REAIS.has(next.norm)) next.used = true
  return chosen.cents
}
