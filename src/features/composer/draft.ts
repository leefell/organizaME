/**
 * Rascunho do campo de lançamento em localStorage['om:draft']. Sobrevive a
 * recarregar a página e a sessão expirada (Review Focus 5): só é apagado
 * quando o servidor confirma o lançamento.
 */
export const DRAFT_KEY = 'om:draft'

export function readDraft(): string {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? ''
  } catch {
    return ''
  }
}

export function writeDraft(text: string) {
  try {
    if (text) localStorage.setItem(DRAFT_KEY, text)
    else localStorage.removeItem(DRAFT_KEY)
  } catch {
    // sem storage: o rascunho vale só nesta aba
  }
}
