import type { Category, ParsedEntry, ParserMemory } from '../types.ts'
import { tokenize, words } from './normalize.ts'

const KEYWORD_POINTS = 3
const MAX_SUGGESTIONS = 3

/**
 * Pontua as categorias ativas pelo título: cada palavra-chave (ou o nome da categoria) presente
 * vale 3 pontos; a memória aprendida vale `hits` por palavra. Maior pontuação vence; empate no topo
 * = `low`; nenhum ponto = `none`. `suggestions` traz até 3 categorias pontuadas, em ordem.
 */
export function scoreCategories(
  title: string,
  categories: Category[],
  memory: ParserMemory,
): Pick<ParsedEntry, 'categoryId' | 'suggestions' | 'confidence'> {
  const active = categories.filter((c) => c.archivedAt === null)
  const text = ` ${words(title).join(' ')} `
  const tokens = [...new Set(tokenize(title))]

  const scored = active
    .map((c, order) => {
      const keywords = new Set([c.name, ...c.keywords].map((k) => words(k).join(' ')).filter(Boolean))
      let score = 0
      for (const k of keywords) if (text.includes(` ${k} `)) score += KEYWORD_POINTS
      for (const tok of tokens) score += memory[tok]?.[c.id] ?? 0
      return { id: c.id, score, order }
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)

  const top = scored[0]
  if (!top) return { categoryId: null, suggestions: [], confidence: 'none' }
  const tie = scored[1]?.score === top.score
  return {
    categoryId: top.id,
    suggestions: scored.slice(0, MAX_SUGGESTIONS).map((s) => s.id),
    confidence: tie ? 'low' : 'high',
  }
}
