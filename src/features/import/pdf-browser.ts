/**
 * pdf.js no navegador (portado do card-statement-importer). O worker é servido pelo próprio app,
 * sem CDN: o PDF nunca sai do aparelho. Carregado sob demanda, só quando o usuário escolhe um PDF.
 */
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { extractPdfLines, type PdfJsLike } from '@shared/import/pdf-text.ts'

GlobalWorkerOptions.workerSrc = workerUrl

export function readPdfFileLines(bytes: Uint8Array): Promise<string[]> {
  return extractPdfLines({ getDocument } as unknown as PdfJsLike, bytes)
}
