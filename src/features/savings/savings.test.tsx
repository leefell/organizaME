import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@/test/render.tsx'

describe('Caixinhas', () => {
  it('atualizar o saldo de uma caixinha muda o total guardado', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/caixinhas')
    // seed: reserva 10.520 + viagem 2.850 + notebook 1.650 = 15.020
    expect(await screen.findByText('R$ 15.020')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Viagem pro Nordeste/ }))
    const dialog = screen.getByRole('dialog')
    const input = within(dialog).getByLabelText('Quanto tem hoje? (R$)')
    expect(input).toHaveValue('2.850,00')
    await user.clear(input)
    await user.type(input, '3.100')
    await user.click(within(dialog).getByRole('button', { name: 'Salvar saldo' }))

    expect(await screen.findByText('R$ 15.270')).toBeInTheDocument()
    await waitFor(async () => {
      const o = await api.getSavings()
      expect(o.boxes.find((b) => b.id === 'box-viagem')).toMatchObject({ balanceCents: 310000, updatedOn: '2026-11-19' })
    })
  })
})
