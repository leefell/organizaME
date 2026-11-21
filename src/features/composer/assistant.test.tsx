import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderApp } from '@/test/render.tsx'

beforeEach(() => localStorage.clear())

describe('Assistente no campo', () => {
  it('a proposta só é aplicada depois de Confirmar', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/')
    const adjustments = () => api.mock.state().transactions.filter((t) => t.adjustment)
    const december = async () => (await api.getMonth('2026-12')).statements.find((s) => s.paymentMethodId === 'nubank')?.totalCents

    const input = await screen.findByRole('textbox', { name: 'Lançamento' })
    await user.type(input, 'ajusta a fatura do nubank de dezembro para 1430{Enter}')

    const proposal = await screen.findByRole('group', { name: 'Proposta do assistente' })
    expect(within(proposal).getByText(/Ajustar a fatura do Nubank de dezembro .* para R\$\s?1\.430,00/)).toBeInTheDocument()
    // Mostrar a proposta não escreve nada.
    expect(adjustments()).toHaveLength(0)
    expect(await december()).not.toBe(143000)

    await user.click(within(proposal).getByRole('button', { name: 'Confirmar' }))

    expect(await within(proposal).findByText('Feito.')).toBeInTheDocument()
    await waitFor(() => expect(adjustments()).toHaveLength(1))
    expect(await december()).toBe(143000)
  })
})
