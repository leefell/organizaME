import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { formatBRL } from '@/lib/format.ts'
import { renderApp } from '@/test/render.tsx'

const nubankItem = async () => {
  const cards = await screen.findByRole('region', { name: 'Cartões' })
  return within(cards).getByText('Nubank').closest('li')!
}

describe('Mês', () => {
  it('dezembro mostra a fatura de dezembro do Nubank com o total certo do mock', async () => {
    const { api } = renderApp('/mes/2026-12')
    const item = await nubankItem()
    const esperado = api.mock
      .state()
      .transactions.filter((t) => t.paymentMethodId === 'nubank' && t.statementMonth === '2026-12')
      .reduce((s, t) => s + t.amountCents, 0)
    expect(esperado).toBeGreaterThan(0)
    expect(item).toHaveTextContent('Fatura de dezembro')
    expect(item).toHaveTextContent(formatBRL(esperado))
  })
})

describe('Pagar fatura', () => {
  it('paga o total sem confirmação e o Desfazer chama unpay', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/mes/2026-12')
    const item = await nubankItem()
    const daFatura = () => api.mock.state().transactions.filter((t) => t.paymentMethodId === 'nubank' && t.statementMonth === '2026-12')
    const pendentesAntes = daFatura().filter((t) => t.status === 'pending').map((t) => t.id)
    expect(pendentesAntes.length).toBeGreaterThan(0)

    await user.click(within(item).getByRole('button', { name: /^Pagar R\$/ }))
    expect(await screen.findByText('Fatura de dezembro paga')).toBeInTheDocument()
    expect(daFatura().every((t) => t.status === 'paid')).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(daFatura().filter((t) => t.status === 'pending').map((t) => t.id).sort()).toEqual([...pendentesAntes].sort()))
  })
})
