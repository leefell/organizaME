import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { looksLikeNubankInvoice, parseNubankPdfLines } from './nubank-pdf.ts'
import { groupIntoLines } from './pdf-text.ts'

const lines = readFileSync(resolve(import.meta.dirname, 'fixtures/fatura-ficticia-pdf.txt'), 'utf8').split(/\r?\n/).filter(Boolean)

describe('parseNubankPdfLines — fatura fictícia no layout do PDF', () => {
  const r = parseNubankPdfLines(lines)

  it('reconhece a fatura e o mês de referência pelo vencimento', () => {
    expect(looksLikeNubankInvoice(lines)).toBe(true)
    expect(r.referenceMonth).toBe('2027-01')
    expect(r.errors).toEqual([])
  })

  it('lê todos os lançamentos, na ordem, com posição como base do ID', () => {
    expect(r.lines.map((l) => [l.sourceLine, l.description])).toEqual([
      [1, 'Loja Fictícia Móveis - Parcela 3/10'],
      [2, 'Padaria Pão Quente'],
      [3, 'Padaria Pão Quente'],
      [4, 'Estorno de "Loja Exemplo Online"'],
      [5, 'Streaming Exemplo - NuPay'],
      [6, 'IOF de "Loja Internacional Exemplo"'],
      [7, 'Mercado Bom Preço'],
      [8, 'Farmácia Saúde Já'],
      [9, 'Pagamento em 05 DEZ'],
    ])
  })

  it('deduz o ano na virada: dezembro é do ano anterior ao vencimento de janeiro', () => {
    expect(r.lines[0]!.date).toBe('2026-12-03')
    expect(r.lines[6]!.date).toBe('2027-01-02')
  })

  it('valor na linha de baixo (estorno) e valor com milhar', () => {
    expect(r.lines[3]).toMatchObject({ kind: 'estorno', amountCents: -5990 })
    expect(r.lines[6]!.amountCents).toBe(123147)
  })

  it('tipos, parcela e final do cartão', () => {
    expect(r.lines.map((l) => l.kind)).toEqual(['compra', 'compra', 'compra', 'estorno', 'compra', 'tarifa', 'compra', 'compra', 'pagamento'])
    expect(r.lines[0]!.installment).toEqual({ n: 3, total: 10 })
    expect(r.lines[0]!.cardLast4).toBe('1111')
    expect(r.lines[4]!.cardLast4).toBeUndefined()
    expect(r.lines[7]!.cardLast4).toBe('3333')
  })

  it('não leva nome de titular, limite nem rodapé para o domínio', () => {
    const s = JSON.stringify(r)
    for (const pii of ['Fulana', 'FULANA', 'Ciclano', 'Limite', 'CNPJ', 'regulação']) expect(s).not.toContain(pii)
  })
})

describe('parseNubankPdfLines — erros', () => {
  it('sem vencimento não adivinha o ano', () => {
    const r = parseNubankPdfLines(['TRANSAÇÕES DE 02 DEZ A 02 JAN', '03 DEZ Loja R$ 10,00'])
    expect(r.lines).toEqual([])
    expect(r.errors[0]?.reason).toMatch(/vencimento/)
  })

  it('lançamento sem valor vira erro com a posição', () => {
    const r = parseNubankPdfLines(['FATURA 10 JAN 2027', 'TRANSAÇÕES', '03 DEZ Loja sem valor', '04 DEZ Outra R$ 5,00'])
    expect(r.errors).toEqual([{ sourceLine: 1, reason: expect.stringMatching(/valor/) }])
    expect(r.lines.map((l) => l.sourceLine)).toEqual([2])
  })

  it('outro documento não é reconhecido como fatura', () => {
    expect(looksLikeNubankInvoice(['Extrato da conta', 'Saldo R$ 10,00'])).toBe(false)
  })
})

describe('groupIntoLines', () => {
  it('junta pedaços da mesma linha visual, de cima para baixo e da esquerda para a direita', () => {
    const out = groupIntoLines([
      { page: 1, x: 300, y: 700, str: 'R$ 52,31' },
      { page: 1, x: 50, y: 700.8, str: '15 OUT' },
      { page: 1, x: 120, y: 699.5, str: 'Loja' },
      { page: 1, x: 50, y: 680, str: 'linha de baixo' },
      { page: 2, x: 50, y: 800, str: 'página 2' },
      { page: 1, x: 10, y: 600, str: '   ' },
    ])
    expect(out).toEqual(['15 OUT Loja R$ 52,31', 'linha de baixo', 'página 2'])
  })
})
