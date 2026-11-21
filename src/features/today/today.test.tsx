import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { createMockApi } from '@/api/mock.ts'
import { createSeed } from '@/api/seed.ts'
import { TEST_NOW } from '@/test/clock.ts'
import { renderApp } from '@/test/render.tsx'

const input = () => screen.getByRole('textbox', { name: 'Lançamento' })
const sendButton = () => screen.getByRole('button', { name: 'Lançar' })
const todayList = () => screen.getByRole('region', { name: 'hoje' })

async function ready() {
  // Espera o mês e o contexto do leitor carregarem.
  await screen.findByRole('button', { name: /livres até dia 30/ })
  await waitFor(() => expect(within(todayList()).getAllByRole('listitem').length).toBeGreaterThan(0))
}

describe('Hoje', () => {
  beforeEach(() => localStorage.clear())

  it('mostra os livres do mês, a fatura aberta e os lançamentos de hoje', async () => {
    renderApp('/')
    await ready()
    // seed: entrou 7.300,00, saiu 4.259,60 → livres 3.040,40
    expect(screen.getByRole('button', { name: /R\$ 3\.040,40 livres até dia 30/ })).toBeInTheDocument()
    expect(screen.getByText(/Fatura de dezembro/)).toBeInTheDocument()
    expect(within(todayList()).getByText('Café')).toBeInTheDocument()
    expect(within(todayList()).queryByText('Chaveiro')).not.toBeInTheDocument() // é de ontem
  })

  it('tocar no número explica o cálculo', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await ready()
    await user.click(screen.getByRole('button', { name: /livres até dia 30/ }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Entrou no mês')).toBeInTheDocument()
    expect(within(dialog).getByText(/Compras no crédito contam no mês em que foram feitas/)).toBeInTheDocument()
  })

  it('digitar "32 almoço" mostra as fichas R$ 32,00 e Comer fora', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await ready()
    await user.type(input(), '32 almoço')
    const preview = screen.getByRole('group', { name: 'Prévia do lançamento' })
    expect(within(preview).getByText('R$ 32,00')).toBeInTheDocument()
    expect(within(preview).getByText('Comer fora')).toBeInTheDocument()
    expect(within(preview).getByText('hoje')).toBeInTheDocument()
    expect(within(preview).getByText('Pix')).toBeInTheDocument()
    expect(sendButton()).toBeEnabled()
  })

  it('"almoço" sem valor desabilita o envio e diz o que falta (Review Focus 3)', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await ready()
    await user.type(input(), 'almoço')
    expect(sendButton()).toBeDisabled()
    expect(screen.getByText('Faltou o valor. Ex.: 32 almoço')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(input()).toHaveValue('almoço')
  })

  it('Enter lança: limpa o campo, o item entra na lista e o retorno mostra o que sobra', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/')
    await ready()
    await user.type(input(), '32 almoço{Enter}')
    expect(input()).toHaveValue('')
    expect(await within(todayList()).findByText('Almoço')).toBeInTheDocument()
    // meta 600,00 − (184,80 já gastos + 32,00) = 383,20
    expect(await screen.findByText('Comer fora: sobram R$ 383,20')).toBeInTheDocument()
    expect(api.mock.state().transactions.filter((t) => t.title === 'Almoço' && t.date === '2026-11-19')).toHaveLength(1)
    expect(localStorage.getItem('om:draft')).toBeNull()
  })

  it('Desfazer apaga o lançamento', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/')
    await ready()
    await user.type(input(), '32 almoço{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(within(todayList()).queryByText('Almoço')).not.toBeInTheDocument())
    expect(api.mock.state().transactions.some((t) => t.title === 'Almoço' && t.date === '2026-11-19')).toBe(false)
  })

  it('categoria incerta mostra sugestões; um toque escolhe e é o que salva', async () => {
    const user = userEvent.setup()
    const seed = createSeed()
    seed.memory.pao = { mercado: 1, 'comer-fora': 1 }
    const { api } = renderApp('/', { seed })
    await ready()
    await user.type(input(), 'pão 9')
    const preview = screen.getByRole('group', { name: 'Prévia do lançamento' })
    const mercado = within(preview).getByRole('button', { name: /Categoria Mercado/ })
    const comer = within(preview).getByRole('button', { name: /Categoria Comer fora/ })
    const picked = mercado.getAttribute('aria-pressed') === 'true' ? comer : mercado
    await user.click(picked)
    expect(picked).toHaveAttribute('aria-pressed', 'true')
    await user.click(sendButton())
    const expected = picked === mercado ? 'mercado' : 'comer-fora'
    await waitFor(() => expect(api.mock.state().transactions.find((t) => t.title === 'Pão')?.categoryId).toBe(expected))
  })

  it('tocar numa ficha abre o formulário completo, e o que muda lá vale no lançamento', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/')
    await ready()
    await user.type(input(), '32 almoço')
    await user.click(screen.getByRole('button', { name: /Categoria Comer fora, editar/ }))
    const dialog = screen.getByRole('dialog', { name: 'Lançamento' })
    await user.click(within(dialog).getByRole('button', { name: 'Mercado' }))
    await user.type(within(dialog).getByLabelText('Nota'), 'com a Ana')
    await user.click(within(dialog).getByRole('button', { name: 'Lançar' }))
    await waitFor(() => {
      const t = api.mock.state().transactions.find((x) => x.title === 'Almoço' && x.date === '2026-11-19')
      expect(t).toMatchObject({ categoryId: 'mercado', note: 'com a Ana' })
    }, { timeout: 5000 }) // a nota vai num segundo pedido (PATCH) depois do lançamento; o CI é mais lento
  })

  it('sessão expirada no meio do uso não perde o texto (Review Focus 5)', async () => {
    const user = userEvent.setup()
    const api = createMockApi(createSeed(), { now: TEST_NOW })
    renderApp('/', { api })
    await ready()
    api.mock.setAuthenticated(false)
    await user.type(input(), '32 almoço{Enter}')
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(localStorage.getItem('om:draft')).toBe('32 almoço')
    expect(screen.getByText('O que você estava escrevendo ficou guardado.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Senha'), 'minha-senha{Enter}')
    await ready()
    expect(input()).toHaveValue('32 almoço')
    expect(api.mock.state().transactions.some((t) => t.title === 'Almoço' && t.date === '2026-11-19')).toBe(false)
  })

  it('o rascunho sobrevive a recarregar a página', async () => {
    const user = userEvent.setup()
    const first = renderApp('/')
    await ready()
    await user.type(input(), '18 uber')
    first.unmount()
    renderApp('/')
    await ready()
    expect(input()).toHaveValue('18 uber')
  })
})
