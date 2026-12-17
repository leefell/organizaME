import { describe, expect, it } from 'vitest'
import { tokenizeCsv } from './csv.ts'

describe('tokenizeCsv', () => {
  it('lê registros simples com LF e CRLF', () => {
    expect(tokenizeCsv('a,b\n1,2\r\n3,4').records).toEqual([
      { line: 1, fields: ['a', 'b'] },
      { line: 2, fields: ['1', '2'] },
      { line: 3, fields: ['3', '4'] },
    ])
  })

  it('remove BOM UTF-8', () => {
    expect(tokenizeCsv('﻿date,title').records[0]?.fields).toEqual(['date', 'title'])
  })

  it('aceita vírgula, aspas escapadas e quebra de linha dentro de aspas', () => {
    const { records } = tokenizeCsv('t\n"A, B"\n"Diz ""oi"""\n"linha1\nlinha2"\nfim')
    expect(records.map((r) => r.fields[0])).toEqual(['t', 'A, B', 'Diz "oi"', 'linha1\nlinha2', 'fim'])
    // O registro depois do campo multilinha aponta a linha física correta.
    expect(records.at(-1)?.line).toBe(6)
  })

  it('ignora linhas vazias, inclusive a final', () => {
    const { records } = tokenizeCsv('a\n\n1\n')
    expect(records).toEqual([
      { line: 1, fields: ['a'] },
      { line: 3, fields: ['1'] },
    ])
  })

  it('preserva campos vazios', () => {
    expect(tokenizeCsv('a,,c').records[0]?.fields).toEqual(['a', '', 'c'])
  })

  it('informa aspas não fechadas', () => {
    expect(tokenizeCsv('a\n"aberto').unterminatedQuoteAt).toBe(2)
  })
})
