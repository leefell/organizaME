/**
 * Tokenizador CSV mínimo (RFC 4180): aspas, aspas escapadas ("") e quebras de linha
 * dentro de campos entre aspas. Cada registro guarda a linha física em que começa,
 * para que os erros apontem a linha que o usuário vê no arquivo.
 */

export interface CsvRecord {
  /** Linha física (1-based) em que o registro começa. */
  line: number
  fields: string[]
  /** Texto depois da aspa de fechamento (ex.: "1"0). O registro não é confiável. */
  malformed?: boolean
}

export interface CsvTokenizeResult {
  records: CsvRecord[]
  /** Linha onde começou um campo entre aspas que nunca foi fechado. */
  unterminatedQuoteAt?: number
}

export function tokenizeCsv(input: string, delimiter = ','): CsvTokenizeResult {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const records: CsvRecord[] = []

  let fields: string[] = []
  let field = ''
  let inQuotes = false
  let afterClosingQuote = false
  let malformed = false
  let quoteStartLine = 0
  let line = 1
  let recordLine = 1

  const endRecord = () => {
    fields.push(field)
    // Linha totalmente vazia não é registro.
    if (!(fields.length === 1 && fields[0] === '')) {
      records.push(malformed ? { line: recordLine, fields, malformed } : { line: recordLine, fields })
    }
    fields = []
    field = ''
    malformed = false
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
          afterClosingQuote = true
        }
      } else {
        // \n e \r isolado são quebras físicas; o \r de um \r\n é contado pelo \n.
        if (ch === '\n' || (ch === '\r' && text[i + 1] !== '\n')) line++
        field += ch
      }
      continue
    }

    if (afterClosingQuote) {
      afterClosingQuote = false
      if (ch !== delimiter && ch !== '\r' && ch !== '\n') malformed = true
    }

    if (ch === '"' && field === '') {
      inQuotes = true
      quoteStartLine = line
    } else if (ch === delimiter) {
      fields.push(field)
      field = ''
    } else if (ch === '\r') {
      // Ignorado; o \n seguinte fecha o registro. \r isolado também fecha.
      if (text[i + 1] !== '\n') {
        endRecord()
        line++
        recordLine = line
      }
    } else if (ch === '\n') {
      endRecord()
      line++
      recordLine = line
    } else {
      field += ch
    }
  }

  if (inQuotes) {
    return { records, unterminatedQuoteAt: quoteStartLine }
  }
  if (field !== '' || fields.length > 0) endRecord()

  return { records }
}
