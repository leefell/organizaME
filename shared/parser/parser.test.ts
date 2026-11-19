import { describe, expect, it } from 'vitest'
import { learn, parseEntry, tokenize } from './index.ts'
import type { Category, ParsedEntry, ParserContext, PaymentMethod } from '../types.ts'

const cat = (id: string, keywords: string[] = []): Category => ({
  id, name: id, color: '#E4572E', emoji: '', keywords, monthlyBudgetCents: null, archivedAt: null,
})
const pm = (id: string, kind: PaymentMethod['kind'], extra: Partial<PaymentMethod> = {}): PaymentMethod => ({
  id, name: id, kind, aliases: [], closingDay: null, dueDay: null, limitCents: null, archivedAt: null, ...extra,
})

const ctx: ParserContext = {
  today: '2026-11-19',
  categories: [
    cat('mercado', ['mercado', 'supermercado']),
    cat('comer-fora', ['restaurante', 'lanche']),
    cat('transporte', ['uber', '99', 'onibus']),
    cat('casa'),
  ],
  paymentMethods: [
    pm('pix', 'pix'),
    pm('nubank', 'credit', { aliases: ['nu', 'roxinho'], closingDay: 28, dueDay: 5 }),
    pm('dinheiro', 'cash'),
  ],
  memory: { almoco: { 'comer-fora': 5 }, pao: { mercado: 1, 'comer-fora': 1 } },
  defaults: { paymentMethodId: 'pix', creditCardId: 'nubank' },
}

const parse = (text: string) => parseEntry(text, ctx)

describe('parseEntry: tabela do plano', () => {
  it('32 almoço', () => {
    expect(parse('32 almoço')).toEqual<ParsedEntry>({
      amountCents: 3200,
      kind: 'expense',
      date: '2026-11-19',
      title: 'Almoço',
      categoryId: 'comer-fora',
      suggestions: ['comer-fora'],
      confidence: 'high',
      paymentMethodId: 'pix',
      installments: null,
    })
  })

  it('uber 18,40 ontem', () => {
    expect(parse('uber 18,40 ontem')).toMatchObject({ amountCents: 1840, date: '2026-11-18', title: 'Uber', categoryId: 'transporte', confidence: 'high' })
  })

  it('mercado 250 segunda', () => {
    expect(parse('mercado 250 segunda')).toMatchObject({ amountCents: 25000, date: '2026-11-16', categoryId: 'mercado' })
  })

  it('pão 9: empate vira sugestões', () => {
    const r = parse('pão 9')
    expect(r.amountCents).toBe(900)
    expect(r.confidence).toBe('low')
    expect(r.categoryId).toBe(r.suggestions[0])
    expect(r.suggestions).toEqual(expect.arrayContaining(['mercado', 'comer-fora']))
  })

  it('45 coisa estranha: sem palpite', () => {
    expect(parse('45 coisa estranha')).toMatchObject({ amountCents: 4500, categoryId: null, confidence: 'none', suggestions: [] })
  })

  it('almoço: sem valor (Review Focus 3)', () => {
    expect(parse('almoço').amountCents).toBeNull()
  })

  it('recebi 5000 salário', () => {
    expect(parse('recebi 5000 salário')).toMatchObject({ kind: 'income', amountCents: 500000, title: 'Salário' })
  })

  it('+ 300 freela', () => {
    expect(parse('+ 300 freela')).toMatchObject({ kind: 'income', amountCents: 30000 })
  })

  it('1200 tv 10x nubank', () => {
    expect(parse('1200 tv 10x nubank')).toMatchObject({
      amountCents: 120000, installments: { count: 10, mode: 'total' }, paymentMethodId: 'nubank', title: 'Tv',
    })
  })

  it('10x de 120 tv: valor de cada parcela, cartão padrão', () => {
    expect(parse('10x de 120 tv')).toMatchObject({
      amountCents: 12000, installments: { count: 10, mode: 'each' }, paymentMethodId: 'nubank',
    })
  })

  it('tênis 400 em 4 vezes', () => {
    expect(parse('tênis 400 em 4 vezes')).toMatchObject({ amountCents: 40000, installments: { count: 4, mode: 'total' }, title: 'Tênis' })
  })

  it('32 almoço no roxinho', () => {
    expect(parse('32 almoço no roxinho')).toMatchObject({ paymentMethodId: 'nubank', title: 'Almoço' })
  })

  it('luz 180 dia 5', () => {
    expect(parse('luz 180 dia 5')).toMatchObject({ amountCents: 18000, date: '2026-11-05', title: 'Luz' })
  })

  it('aluguel 1.500 5/12', () => {
    expect(parse('aluguel 1.500 5/12')).toMatchObject({ amountCents: 150000, date: '2026-12-05', title: 'Aluguel' })
  })

  it('R$ 1.200,50 notebook', () => {
    expect(parse('R$ 1.200,50 notebook')).toMatchObject({ amountCents: 120050, title: 'Notebook' })
  })
})

describe('parseEntry: casos extras', () => {
  it('valor colado no R$ e 1,2k', () => {
    expect(parse('R$32 lanche').amountCents).toBe(3200)
    expect(parse('1,2k bicicleta').amountCents).toBe(120000)
  })

  it('anteontem, dia da semana com acento e hoje explícito', () => {
    expect(parse('20 padaria anteontem').date).toBe('2026-11-17')
    expect(parse('20 padaria sábado').date).toBe('2026-11-14')
    expect(parse('20 padaria hoje').date).toBe('2026-11-19')
  })

  it('data com ano', () => {
    expect(parse('ipva 900 10/01/2027').date).toBe('2027-01-10')
  })

  it('forma de pagamento pelo nome, sem acento e maiúsculas', () => {
    expect(parse('15 café DINHEIRO')).toMatchObject({ paymentMethodId: 'dinheiro', title: 'Café' })
    expect(parse('15 café nu')).toMatchObject({ paymentMethodId: 'nubank', title: 'Café' })
  })

  it('palavra-chave com acento no texto casa sem acento', () => {
    expect(parse('5 ônibus').categoryId).toBe('transporte')
  })

  it('palavra-chave vence memória fraca', () => {
    const r = parseEntry('50 lanche', { ...ctx, memory: { lanche: { mercado: 2 } } })
    expect(r).toMatchObject({ categoryId: 'comer-fora', confidence: 'high', suggestions: ['comer-fora', 'mercado'] })
  })

  it('ignora categorias arquivadas e formas arquivadas', () => {
    const archived = {
      ...ctx,
      categories: ctx.categories.map((c) => (c.id === 'comer-fora' ? { ...c, archivedAt: '2026-01-01T00:00:00Z' } : c)),
      paymentMethods: ctx.paymentMethods.map((p) => (p.id === 'dinheiro' ? { ...p, archivedAt: '2026-01-01T00:00:00Z' } : p)),
    }
    expect(parseEntry('32 almoço', archived)).toMatchObject({ categoryId: null, confidence: 'none' })
    expect(parseEntry('32 almoço dinheiro', archived).paymentMethodId).toBe('pix')
  })

  it('parcela citando forma que não é crédito usa o cartão padrão', () => {
    expect(parse('600 celular 3x pix')).toMatchObject({ paymentMethodId: 'nubank', installments: { count: 3, mode: 'total' } })
  })

  it('1x não é parcelamento', () => {
    expect(parse('100 fone 1x').installments).toBeNull()
  })

  it('sem forma padrão e sem menção → null', () => {
    expect(parseEntry('32 almoço', { ...ctx, defaults: { paymentMethodId: null, creditCardId: null } }).paymentMethodId).toBeNull()
  })

  it('só valor: título vazio', () => {
    expect(parse('32')).toMatchObject({ amountCents: 3200, title: '' })
  })

  it('texto vazio', () => {
    expect(parse('   ')).toMatchObject({ amountCents: null, title: '' })
  })

  it('preposição antes de data é limpa do título', () => {
    expect(parse('25 cinema no sábado').title).toBe('Cinema')
  })

  it('preposição no meio do título fica', () => {
    expect(parse('12 café da manhã').title).toBe('Café da manhã')
  })

  it('número que sobra continua no título', () => {
    expect(parse('80 presente 2 filhos').title).toBe('Presente 2 filhos')
  })
})

describe('parseEntry: achados da revisão (Peneira)', () => {
  it('número que é palavra-chave (99) não vira valor quando há outro número', () => {
    expect(parse('99 18')).toMatchObject({ amountCents: 1800, title: '99', categoryId: 'transporte' })
    expect(parse('99 pop 18')).toMatchObject({ amountCents: 1800, title: '99 pop', categoryId: 'transporte' })
    expect(parse('99 uber')).toMatchObject({ amountCents: 9900 })
  })

  it('Nx seguido de palavra comum é quantidade, não parcela', () => {
    expect(parse('2x coxinha 12')).toMatchObject({ installments: null, amountCents: 1200, title: '2x coxinha', paymentMethodId: 'pix' })
    expect(parse('1200 tv 10x nubank').installments).toEqual({ count: 10, mode: 'total' })
    expect(parse('tv 10x de 120').installments).toEqual({ count: 10, mode: 'each' })
    expect(parse('1200 tv 10x ontem')).toMatchObject({ installments: { count: 10, mode: 'total' }, date: '2026-11-18' })
  })

  it('valor acima do teto do banco não é aceito', () => {
    expect(parse('99999999999 casa').amountCents).toBeNull()
    expect(parse('30000000 casa').amountCents).toBeNull()
    expect(parse('21474836 casa').amountCents).toBe(2147483600)
  })

  it('parcelas cujo total passa do teto são descartadas', () => {
    expect(parse('10x de 20000000 casa')).toMatchObject({ amountCents: 2000000000, installments: null })
  })

  it('total menor que o número de parcelas descarta a parcela', () => {
    expect(parse('0,05 tv 10x')).toMatchObject({ amountCents: 5, installments: null })
  })

  it('"reais" depois do valor ou colado nele', () => {
    expect(parse('32 reais almoço')).toMatchObject({ amountCents: 3200, title: 'Almoço' })
    expect(parse('32reais almoço')).toMatchObject({ amountCents: 3200, title: 'Almoço' })
    expect(parse('1 real bala')).toMatchObject({ amountCents: 100, title: 'Bala' })
  })

  it('"paguei" força despesa mesmo com "salário"', () => {
    expect(parse('paguei salário diarista 300')).toMatchObject({ kind: 'expense', amountCents: 30000, title: 'Salário diarista' })
  })

  it('D/M com dia inexistente usa o último dia do mês', () => {
    expect(parse('luz 180 31/11')).toMatchObject({ date: '2026-11-30', title: 'Luz' })
  })
})

describe('tokenize e learn', () => {
  it('tokenize: minúsculas, sem acento, sem stopwords, tamanho ≥ 3', () => {
    expect(tokenize('Almoço no Shopping com a Ana')).toEqual(['almoco', 'shopping', 'ana'])
    expect(tokenize('Pão de queijo')).toEqual(['pao', 'queijo'])
    expect(tokenize('Tv')).toEqual([])
  })

  it('learn do plano', () => {
    expect(learn({}, 'Almoço no shopping', 'comer-fora')).toEqual({ almoco: { 'comer-fora': 1 }, shopping: { 'comer-fora': 1 } })
  })

  it('learn acumula sem mutar a memória original', () => {
    const before = { almoco: { 'comer-fora': 5 } }
    const after = learn(before, 'Almoço', 'comer-fora')
    expect(after).toEqual({ almoco: { 'comer-fora': 6 } })
    expect(before).toEqual({ almoco: { 'comer-fora': 5 } })
  })

  it('learn conta palavra repetida uma vez só', () => {
    expect(learn({}, 'pão pão', 'mercado')).toEqual({ pao: { mercado: 1 } })
  })
})
