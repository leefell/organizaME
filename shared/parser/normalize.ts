/** Minúsculas e sem acento. */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

export const STOPWORDS = new Set(['de', 'do', 'da', 'no', 'na', 'em', 'com', 'o', 'a', 'e', 'pra', 'para'])

/** Preposições que ligam o título a uma parte reconhecida ("almoço **no** roxinho", "**em** 4 vezes"). */
export const CONNECTORS = new Set(['de', 'do', 'da', 'no', 'na', 'em', 'com', 'pelo', 'pela', 'via', 'pra', 'para'])

/** Palavras de um texto normalizado (separa em tudo que não é letra ou dígito). */
export function words(s: string): string[] {
  return normalize(s).split(/[^a-z0-9]+/).filter(Boolean)
}

/** Palavras do título que alimentam a memória: sem acento, sem stopwords, tamanho ≥ 3. */
export function tokenize(title: string): string[] {
  return words(title).filter((w) => w.length >= 3 && !STOPWORDS.has(w))
}

/** Um pedaço do texto digitado. `used` marca o que o leitor já reconheceu (e sai do título). */
export interface Tok {
  raw: string
  /** Normalizado, sem pontuação final. */
  norm: string
  used: boolean
}

export function toTokens(text: string): Tok[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ raw, norm: normalize(raw).replace(/[.,;:!?]+$/, ''), used: false }))
}

/** Marca como usadas as preposições logo antes de `index` (ainda não usadas). */
export function useConnectorsBefore(toks: Tok[], index: number): void {
  for (let i = index - 1; i >= 0; i--) {
    const t = toks[i]!
    if (t.used || !CONNECTORS.has(t.norm)) return
    t.used = true
  }
}
