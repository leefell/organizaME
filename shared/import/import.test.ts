import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readCsv, readPdfLines } from './index.ts'
import { accountTitle } from './nubank-account-csv.ts'

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8')

describe('fatura do cartão (CSV) → lançamentos', () => {
  const r = readCsv('Nubank_2026-11-22.csv', fixture('fatura-ficticia.csv'))
  const byTitle = (t: string) => r.rows.filter((x) => x.title === t)

  it('reconhece a fatura e sugere o mês pelo nome do arquivo', () => {
    expect(r.source).toBe('nubank-card-csv')
    expect(r.statementMonth).toBe('2026-11')
    expect(r.errors).toEqual([])
  })

  it('compra entra marcada como despesa; parcela vira "(2/6)" na mesma data', () => {
    expect(byTitle('Padaria Pão Quente')[0]).toMatchObject({ kind: 'expense', amountCents: 1250, selected: true, adjustment: false })
    expect(byTitle('Loja Fictícia Móveis (2/6)')[0]).toMatchObject({ date: '2026-10-18', amountCents: 14990, installment: { n: 2, total: 6 } })
  })

  it('estorno entra como crédito da fatura; pagamento nunca entra; tarifa e desconhecido vêm desmarcados', () => {
    expect(byTitle('Estorno de "Loja Exemplo Online"')[0]).toMatchObject({ kind: 'income', adjustment: true, selected: true })
    expect(byTitle('Pagamento recebido')[0]).toMatchObject({ importable: false, selected: false, flag: 'payment' })
    expect(byTitle('Juros de mora')[0]).toMatchObject({ kind: 'expense', selected: false, flag: 'fee' })
    expect(byTitle('Crédito de ajuste')[0]).toMatchObject({ kind: 'income', adjustment: true, selected: false, flag: 'unknown' })
  })

  it('dois cafés idênticos têm chaves diferentes; reler o arquivo dá as mesmas chaves', () => {
    const cafes = byTitle('Cafeteria Grão Fino')
    expect(cafes).toHaveLength(2)
    expect(cafes[0]!.key).not.toBe(cafes[1]!.key)
    const again = readCsv('outro-nome.csv', fixture('fatura-ficticia.csv'))
    expect(again.rows.map((x) => x.key)).toEqual(r.rows.map((x) => x.key))
    expect(new Set(r.rows.map((x) => x.key)).size).toBe(r.rows.length)
  })

  it('novo retrato da fatura em aberto mantém a chave das compras que já estavam', () => {
    const first = readCsv('a.csv', 'date,title,amount\n2026-11-01,Café,8.90\n')
    const second = readCsv('b.csv', 'date,title,amount\n2026-11-01,Café,8.90\n2026-11-02,Mercado,50.00\n2026-11-01,Café,8.90\n')
    expect(second.rows[0]!.key).toBe(first.rows[0]!.key)
    expect(second.rows[2]!.key).not.toBe(first.rows[0]!.key)
  })
})

describe('fatura do cartão (PDF) → lançamentos', () => {
  const r = readPdfLines(fixture('fatura-ficticia-pdf.txt').split(/\r?\n/).filter(Boolean))

  it('usa o mês do vencimento e guarda o final do cartão', () => {
    expect(r.statementMonth).toBe('2027-01')
    expect(r.rows.find((x) => x.title === 'Mercado Bom Preço')).toMatchObject({ amountCents: 123147, cardLast4: '2222', date: '2027-01-02' })
    expect(r.rows.find((x) => x.original.startsWith('Pagamento em'))).toMatchObject({ importable: false })
  })

  it('recusa PDF que não é fatura do Nubank', () => {
    expect(readPdfLines(['Qualquer coisa']).errors[0]!.reason).toMatch(/não parece/)
  })
})

describe('extrato da conta (CSV) → gastos e ganhos', () => {
  const csv = [
    'Data,Valor,Identificador,Descrição',
    '01/11/2026,-45.90,id-1,Compra no débito - Padaria Central',
    '05/11/2026,6500.00,id-2,Transferência recebida pelo Pix - EMPRESA EXEMPLO LTDA - 00.000.000/0001-00 - BANCO X',
    '06/11/2026,-120.00,id-3,Transferência enviada pelo Pix - FULANA DE TAL - •••.123.456-•• - NU PAGAMENTOS',
    '10/11/2026,-850.00,id-4,Pagamento de fatura',
    '11/11/2026,-200.00,id-5,Aplicação RDB',
    '31/02/2026,-1.00,id-6,Data impossível',
  ].join('\n')
  const r = readCsv('NU_123_01NOV2026_30NOV2026.csv', csv)

  it('separa saídas e entradas e usa o Identificador como chave', () => {
    expect(r.source).toBe('nubank-account-csv')
    expect(r.statementMonth).toBeNull()
    expect(r.rows.map((x) => [x.title, x.kind, x.amountCents, x.selected])).toEqual([
      ['Padaria Central', 'expense', 4590, true],
      ['Pix de Empresa Exemplo Ltda', 'income', 650000, true],
      ['Pix para Fulana de Tal', 'expense', 12000, true],
      ['Pagamento de fatura', 'expense', 85000, false],
      ['Aplicação RDB', 'expense', 20000, false],
    ])
    expect(r.rows[0]!.key).toBe('nu-conta:id-1')
    expect(r.errors).toEqual([{ sourceLine: 7, reason: expect.stringMatching(/Data inválida/) }])
  })

  it('não deixa documento no título', () => {
    expect(r.rows.some((x) => /\d{3}\.\d{3}/.test(x.title))).toBe(false)
    expect(accountTitle('Transferência enviada pelo Pix')).toBe('Pix enviado')
  })
})
