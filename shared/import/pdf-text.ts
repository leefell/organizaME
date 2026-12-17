/**
 * Texto de PDF em linhas visuais.
 *
 * O pdf.js devolve pedaços de texto soltos com posição. Aqui eles são agrupados por página e
 * pela coordenada vertical (mesma linha visual), e ordenados da esquerda para a direita.
 * A função de agrupamento é pura; a extração recebe o `getDocument` do pdf.js por parâmetro,
 * para rodar tanto no navegador quanto em Node (testes e validação local).
 */

export interface PdfTextItem {
  page: number
  x: number
  y: number
  str: string
}

/** Tolerância vertical, em pontos, para considerar dois pedaços na mesma linha. */
const SAME_LINE = 2.5

export function groupIntoLines(items: PdfTextItem[]): string[] {
  const byPage = new Map<number, PdfTextItem[]>()
  for (const it of items) {
    if (it.str.trim() === '') continue
    const list = byPage.get(it.page)
    if (list) list.push(it)
    else byPage.set(it.page, [it])
  }

  const lines: string[] = []
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    // Em PDF, y cresce para cima: ordena de cima para baixo.
    const sorted = byPage.get(page)!.slice().sort((a, b) => b.y - a.y || a.x - b.x)
    let current: PdfTextItem[] = []
    let currentY = Number.NaN
    const flush = () => {
      if (current.length === 0) return
      const text = current
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (text) lines.push(text)
      current = []
    }
    for (const it of sorted) {
      if (current.length && Math.abs(it.y - currentY) > SAME_LINE) flush()
      if (current.length === 0) currentY = it.y
      current.push(it)
    }
    flush()
  }
  return lines
}

/** Subconjunto da API do pdf.js usado aqui (evita acoplar os tipos ao bundle). */
export interface PdfJsLike {
  getDocument(params: { data: Uint8Array; isEvalSupported?: boolean; disableFontFace?: boolean; useSystemFonts?: boolean }): {
    promise: Promise<{
      numPages: number
      getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>
    }>
    destroy(): Promise<void>
  }
}

export async function extractPdfLines(pdfjs: PdfJsLike, bytes: Uint8Array): Promise<string[]> {
  // Cópia: o pdf.js transfere o buffer para o worker e o original fica inutilizável.
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false })
  try {
    const doc = await task.promise
    const items: PdfTextItem[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      for (const raw of content.items) {
        const it = raw as { str?: unknown; transform?: unknown }
        if (typeof it.str !== 'string' || !Array.isArray(it.transform)) continue
        items.push({ page: n, x: Number(it.transform[4]), y: Number(it.transform[5]), str: it.str })
      }
    }
    return groupIntoLines(items)
  } finally {
    await task.destroy()
  }
}
