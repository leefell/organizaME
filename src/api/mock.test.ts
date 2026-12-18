import { describe, expect, it } from 'vitest'
import { isApiError } from './client.ts'
import { createMockApi } from './mock.ts'
import { createSeed, SEED_TODAY } from './seed.ts'

const NOW = () => new Date('2026-11-19T15:00:00Z')
const make = () => createMockApi(createSeed(), { now: NOW })

describe('seed de novembro de 2026', () => {
  it('é realista: salário, aluguel recorrente, Nubank com parcelas e ~25 lançamentos no mês', () => {
    const s = createSeed()
    expect(s.today).toBe(SEED_TODAY)
    const nov = s.transactions.filter((t) => t.date.startsWith('2026-11'))
    expect(nov.length).toBeGreaterThanOrEqual(25)
    expect(s.recurrences.map((r) => r.title)).toEqual(expect.arrayContaining(['Salário', 'Aluguel']))
    expect(nov.some((t) => t.paymentMethodId === 'nubank' && t.installmentCount)).toBe(true)
    expect(s.transactions.every((t) => Number.isInteger(t.amountCents) && t.amountCents > 0)).toBe(true)
    expect(s.memory.almoco?.['comer-fora']).toBeGreaterThan(0)
  })
})

describe('createMockApi', () => {
  it('createEntry com o mesmo clientId não duplica', async () => {
    const api = make()
    const a = await api.createEntry({ text: '32 almoço', clientId: 'c1' })
    const b = await api.createEntry({ text: '32 almoço', clientId: 'c1' })
    expect(b.transactions[0]!.id).toBe(a.transactions[0]!.id)
    expect(api.mock.state().transactions.filter((t) => t.clientId === 'c1')).toHaveLength(1)
    expect(a.transactions[0]).toMatchObject({ amountCents: 3200, categoryId: 'comer-fora', paymentMethodId: 'pix', status: 'paid', date: '2026-11-19' })
  })

  it('texto sem valor responde 422 missing_amount', async () => {
    const err = await make().createEntry({ text: 'almoço', clientId: 'c2' }).catch((e: unknown) => e)
    expect(isApiError(err, 422) && err.code).toBe('missing_amount')
  })

  it('"1200 tv 10x nubank" cria 10 parcelas pendentes que somam 1.200 e a primeira cai na fatura de dezembro', async () => {
    const r = await make().createEntry({ text: '1200 tv 10x nubank', clientId: 'c3' })
    expect(r.transactions).toHaveLength(10)
    expect(r.transactions.reduce((s, t) => s + t.amountCents, 0)).toBe(120000)
    expect(r.transactions.every((t) => t.status === 'pending')).toBe(true)
    expect(r.transactions[0]!.statementMonth).toBe('2026-12')
  })

  it('override installments: null força lançamento sem parcelas', async () => {
    const r = await make().createEntry({ text: '1200 tv 10x nubank', clientId: 'c4', overrides: { installments: null } })
    expect(r.transactions).toHaveLength(1)
    expect(r.transactions[0]!.amountCents).toBe(120000)
  })

  it('feedback traz o que sobra da meta da categoria', async () => {
    const api = make()
    const before = await api.getMonth('2026-11')
    const spent = before.totals.byCategory.find((c) => c.categoryId === 'comer-fora')!.spentCents
    const r = await api.createEntry({ text: '32 almoço', clientId: 'c5' })
    expect(r.feedback.remainingBudgetCents).toBe(60000 - spent - 3200)
    expect(r.feedback.freeCents).toBe(before.totals.freeCents - 3200)
  })

  it('materializa recorrências até o mês atual uma vez só e projeta o futuro', async () => {
    const api = make()
    const nov1 = await api.getMonth('2026-11')
    const nov2 = await api.getMonth('2026-11')
    expect(nov2.transactions.length).toBe(nov1.transactions.length)
    const netflix = nov1.transactions.filter((t) => t.recurrenceId === 'rec-netflix')
    expect(netflix).toHaveLength(1)
    expect(netflix[0]).toMatchObject({ status: 'pending', date: '2026-11-22' })
    expect(netflix[0]!.projected).toBeUndefined()

    const before = api.mock.state().transactions.length
    const fev = await api.getMonth('2027-02')
    expect(api.mock.state().transactions.length).toBe(before)
    expect(fev.transactions.find((t) => t.recurrenceId === 'rec-aluguel')).toMatchObject({ projected: true, date: '2027-02-10' })
  })

  it('apagar ocorrência de recorrência some para sempre daquele mês', async () => {
    const api = make()
    const nov = await api.getMonth('2026-11')
    const internet = nov.transactions.find((t) => t.recurrenceId === 'rec-internet')!
    await api.deleteTransaction(internet.id)
    const again = await api.getMonth('2026-11')
    expect(again.transactions.some((t) => t.recurrenceId === 'rec-internet')).toBe(false)
    expect(again.totals.expenseCents).toBe(nov.totals.expenseCents - internet.amountCents)
  })

  it('dezembro mostra a fatura de dezembro do Nubank com o total das compras de 29/10 a 28/11', async () => {
    const api = make()
    await api.getMonth('2026-11')
    const dez = await api.getMonth('2026-12')
    const fatura = dez.statements.find((s) => s.paymentMethodId === 'nubank')!
    const esperado = api.mock
      .state()
      .transactions.filter((t) => t.paymentMethodId === 'nubank' && t.date >= '2026-10-29' && t.date <= '2026-11-28')
      .reduce((s, t) => s + t.amountCents, 0)
    expect(fatura).toMatchObject({ month: '2026-12', closingDate: '2026-11-28', dueDate: '2026-12-05', status: 'open' })
    expect(fatura.totalCents).toBe(esperado)
    expect(esperado).toBeGreaterThan(0)
  })

  it('pagar fatura marca todas as compras dela como pagas', async () => {
    const api = make()
    const paid = await api.payStatement('nubank', '2026-12')
    expect(paid.status).toBe('paid')
    expect(api.mock.state().transactions.filter((t) => t.statementMonth === '2026-12').every((t) => t.status === 'paid')).toBe(true)
  })

  it('categoria em uso é arquivada, sem uso é apagada', async () => {
    const api = make()
    expect(await api.deleteCategory('mercado')).toEqual({ archived: true })
    const nova = await api.createCategory({ name: 'Pets', color: '#4F6B2A' })
    expect(await api.deleteCategory(nova.id)).toEqual({ archived: false })
  })

  it('sem sessão, rotas autenticadas respondem 401', async () => {
    const api = make()
    api.mock.setAuthenticated(false)
    const err = await api.getMonth('2026-11').catch((e: unknown) => e)
    expect(isApiError(err, 401)).toBe(true)
    await expect(api.setupStatus()).resolves.toEqual({ needsSetup: false })
  })

  it('não vaza referências internas (mutar a resposta não muda o estado)', async () => {
    const api = make()
    const cats = await api.listCategories()
    cats[0]!.name = 'Hackeado'
    expect((await api.listCategories())[0]!.name).not.toBe('Hackeado')
  })
})

describe('histórias no mock', () => {
  it('gera as histórias do dia com buildStories e marca vistas', async () => {
    const api = make()
    const stories = await api.getStories()
    expect(stories.length).toBeGreaterThan(0)
    expect(stories.length).toBeLessThanOrEqual(5)
    const kinds = stories.map((s) => s.kind)
    expect(kinds[0]).toBe('due') // conta de luz vence amanhã
    expect(kinds).toContain('statement') // fatura de dezembro aberta
    expect(stories.every((s) => !s.seen)).toBe(true)
    await api.markStorySeen(stories[0]!.key)
    expect((await api.getStories())[0]!.seen).toBe(true)
  })
})

describe('validação no mock (mesmos schemas do servidor)', () => {
  it('cartão de crédito sem fechamento responde 400 invalid_body', async () => {
    const err = await make().createPaymentMethod({ name: 'X', kind: 'credit' }).catch((e: unknown) => e)
    expect(isApiError(err, 400) && err.code).toBe('invalid_body')
  })
  it('trocar crédito para pix sem limpar fechamento responde 400', async () => {
    const err = await make().updatePaymentMethod('nubank', { kind: 'pix' }).catch((e: unknown) => e)
    expect(isApiError(err, 400)).toBe(true)
  })
  it('categoria nova recebe os defaults do schema', async () => {
    const c = await make().createCategory({ name: 'Pets', color: '#4F6B2A' })
    expect(c).toMatchObject({ emoji: '', keywords: [], monthlyBudgetCents: null })
  })
  it('CSV neutraliza fórmulas no título', async () => {
    const api = make()
    await api.createTransaction({ title: '=HYPERLINK("x")', amountCents: 100, kind: 'expense', date: '2026-11-19' })
    const csv = await (await api.exportCsv()).text()
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  })
  it('apagar tudo zera os dados e mantém a sessão', async () => {
    const api = make()
    await api.wipeAllData()
    expect(await api.listCategories()).toEqual([])
    expect(await api.listPaymentMethods()).toEqual([])
    expect(await api.listRecurrences()).toEqual([])
    expect(await api.listInstallments()).toEqual([])
    expect((await api.getSavings()).boxes).toEqual([])
    expect(api.mock.state().transactions).toEqual([])
    expect(await api.getSettings()).toMatchObject({ defaultPaymentMethodId: null, defaultCreditCardId: null })
    expect(await api.me()).toMatchObject({ authenticated: true })
    expect((await api.getMonth('2026-11')).transactions).toEqual([])
    await api.getStories()
  })
})
