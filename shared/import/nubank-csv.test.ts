import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseNubankCsv, suggestReferenceMonth } from './nubank-csv.ts'

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8')

describe('parseNubankCsv — fatura fictícia', () => {
  const result = parseNubankCsv(fixture('fatura-ficticia.csv'))

  it('lê todas as linhas sem erro', () => {
    expect(result.bank).toBe('nubank')
    expect(result.errors).toEqual([])
    expect(result.lines).toHaveLength(14)
  })

  it('preserva os dois cafés idênticos como linhas distintas, cada uma com sua posição', () => {
    const cafes = result.lines.filter((l) => l.description === 'Cafeteria Grão Fino')
    expect(cafes.map((c) => c.sourceLine)).toEqual([3, 4])
    expect(cafes.every((c) => c.amountCents === 890 && c.date === '2026-10-16')).toBe(true)
  })

  it('classifica cada tipo', () => {
    const kindOf = (title: string) => result.lines.find((l) => l.description === title)?.kind
    expect(kindOf('Padaria Pão Quente')).toBe('compra')
    expect(kindOf('Estorno de "Loja Exemplo Online"')).toBe('estorno')
    expect(kindOf('Pagamento recebido')).toBe('pagamento')
    expect(kindOf('IOF de "Loja Internacional Exemplo"')).toBe('tarifa')
    expect(kindOf('Juros de mora')).toBe('tarifa')
    expect(kindOf('Crédito de ajuste')).toBe('desconhecido')
  })

  it('guarda a parcela como metadado e o valor cobrado no ciclo', () => {
    const parcela = result.lines.find((l) => l.installment)
    expect(parcela).toMatchObject({
      description: 'Loja Fictícia Móveis - Parcela 2/6',
      amountCents: 14990,
      installment: { n: 2, total: 6 },
    })
  })

  it('lê descrição entre aspas com vírgula', () => {
    expect(result.lines.some((l) => l.description === 'Restaurante Sabor, Arte & Cia')).toBe(true)
  })

  it('soma das compras bate com a fixture', () => {
    const total = result.lines.filter((l) => l.kind === 'compra').reduce((s, l) => s + l.amountCents, 0)
    // 12,50 + 8,90 + 8,90 + 149,90 + 231,47 + 87,90 + 39,90 + 33,42 + 45,30
    expect(total).toBe(61819)
  })
})

describe('parseNubankCsv — erros', () => {
  it('explica cada linha inválida com número e motivo, e mantém as válidas', () => {
    const result = parseNubankCsv(fixture('com-erros.csv'))
    expect(result.lines.map((l) => l.sourceLine)).toEqual([2])
    expect(result.errors.map((e) => e.sourceLine)).toEqual([3, 4, 5, 6])
    expect(result.errors[0]?.reason).toMatch(/data/i)
    expect(result.errors[1]?.reason).toMatch(/descri/i)
    expect(result.errors[2]?.reason).toMatch(/valor/i)
    expect(result.errors[3]?.reason).toMatch(/colunas/i)
  })

  it('rejeita cabeçalho de outro formato', () => {
    const result = parseNubankCsv('Data;Descrição;Valor\n01/11/2026;X;10,00')
    expect(result.lines).toEqual([])
    expect(result.errors[0]).toMatchObject({ sourceLine: 1 })
    expect(result.errors[0]?.reason).toMatch(/date, title, amount/)
  })

  it('arquivo vazio', () => {
    expect(parseNubankCsv('').errors[0]?.reason).toMatch(/vazio/i)
  })

  it('aceita coluna extra e ordem diferente, descartando o que não usa', () => {
    const result = parseNubankCsv('amount,category,date,title\n10.00,food,2026-11-01,Padaria')
    expect(result.errors).toEqual([])
    expect(result.lines[0]).toMatchObject({ date: '2026-11-01', description: 'Padaria', amountCents: 1000 })
    expect(JSON.stringify(result.lines[0])).not.toContain('food')
  })
})

describe('parseNubankCsv — minimização de dados', () => {
  it('não propaga colunas desconhecidas (ex.: dados pessoais) para as linhas normalizadas', () => {
    const csv = 'date,title,amount,holder,document\n2026-11-01,Padaria,10.00,Fulano de Tal,000.000.000-00'
    const result = parseNubankCsv(csv)
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('Fulano')
    expect(serialized).not.toContain('000.000.000-00')
    // A compra em si continua lá: o teste não passa por descartar a linha inteira.
    expect(result.lines).toHaveLength(1)
    expect(result.lines[0]).toMatchObject({ description: 'Padaria', amountCents: 1000 })
  })

  it('mascara CPF ou número longo dentro da descrição, mantendo a compra', () => {
    // CPFs sintéticos (dígitos verificadores válidos, não pertencem a ninguém conhecido).
    const csv = [
      'date,title,amount',
      '2026-11-01,Pix para 529.982.247-25 Loja,10.00',
      '2026-11-02,Ref 52998224725,20.00',
      '2026-11-03,Cartao 4111 1111 1111 1111,30.00',
    ].join('\n')
    const result = parseNubankCsv(csv)
    const serialized = JSON.stringify(result)
    expect(serialized).not.toMatch(/529\.?982\.?247-?25/)
    expect(serialized).not.toContain('4111')
    expect(result.lines.map((l) => l.description)).toEqual([
      'Pix para [removido] Loja',
      'Ref [removido]',
      'Cartao [removido]',
    ])
    expect(result.lines.map((l) => l.amountCents)).toEqual([1000, 2000, 3000])
  })
})

describe('parseNubankCsv — robustez do CSV', () => {
  it('texto depois de aspa de fechamento vira erro, sem virar valor', () => {
    const result = parseNubankCsv('date,title,amount\n2026-11-01,Padaria,"1"0')
    expect(result.lines).toEqual([])
    expect(result.errors).toEqual([{ sourceLine: 2, reason: expect.stringMatching(/aspas/) }])
  })

  it('coluna obrigatória repetida é ambígua', () => {
    const result = parseNubankCsv('date,title,amount,Amount\n2026-11-01,Padaria,10.00,100.00')
    expect(result.lines).toEqual([])
    expect(result.errors[0]?.reason).toMatch(/repetidas.*amount/)
  })

  it('CR isolado dentro de aspas conta como linha física', () => {
    const result = parseNubankCsv('date,title,amount\r2026-11-01,"Loja\rFilial",10.00\r2026-11-02,Padaria,5.00')
    expect(result.lines.map((l) => l.sourceLine)).toEqual([2, 4])
  })
})

describe('suggestReferenceMonth', () => {
  it.each([
    ['Nubank_2026-11-22.csv', '2026-11'],
    ['nubank_2027-01-05.csv', '2027-01'],
    ['Nubank_2026-13-22.csv', undefined],
    ['fatura.csv', undefined],
  ])('%s -> %s', (name, month) => {
    expect(suggestReferenceMonth(name)).toBe(month)
  })
})
