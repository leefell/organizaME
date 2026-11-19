import type { PaymentMethod } from '../types.ts'
import { useConnectorsBefore, words, type Tok } from './normalize.ts'

/**
 * Procura no texto o nome ou um apelido de uma forma de pagamento ativa (uma ou duas palavras,
 * sem acento e sem diferença de maiúsculas). Devolve a forma encontrada ou `null`.
 */
export function detectPayment(toks: Tok[], methods: PaymentMethod[]): PaymentMethod | null {
  const names = new Map<string, PaymentMethod>()
  for (const m of methods) {
    if (m.archivedAt !== null) continue
    for (const label of [m.name, ...m.aliases]) {
      const key = words(label).join(' ')
      if (key && !names.has(key)) names.set(key, m)
    }
  }

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!
    if (t.used) continue
    const next = toks[i + 1]
    if (next && !next.used) {
      const pair = names.get(`${t.norm} ${next.norm}`)
      if (pair) {
        t.used = next.used = true
        useConnectorsBefore(toks, i)
        return pair
      }
    }
    const single = names.get(t.norm)
    if (single) {
      t.used = true
      useConnectorsBefore(toks, i)
      return single
    }
  }
  return null
}
