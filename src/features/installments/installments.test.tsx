import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@/test/render.tsx'

describe('Parcelamentos', () => {
  it('no formulário, nº de parcelas e mês da última calculam um ao outro, e salvar cria o parcelamento', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/parcelamentos')

    await user.click(await screen.findByRole('button', { name: 'Novo parcelamento' }))
    const dialog = screen.getByRole('dialog', { name: 'Novo parcelamento' })
    const form = within(dialog)

    await user.type(form.getByLabelText('Descrição'), 'Geladeira')
    await user.type(form.getByLabelText('Valor total (R$)'), '1.200')
    fireEvent.change(form.getByLabelText('Mês da 1ª parcela'), { target: { value: '2026-08' } })

    // Parcelas → mês da última
    await user.type(form.getByLabelText('Parcelas'), '12')
    expect(form.getByLabelText('Mês da última')).toHaveValue('2027-07')
    expect(form.getByText(/12x de R\$\s?100,00 · última em jul\/2027/)).toBeInTheDocument()

    // Mês da última → parcelas
    fireEvent.change(form.getByLabelText('Mês da última'), { target: { value: '2026-12' } })
    expect(form.getByLabelText('Parcelas')).toHaveValue('5')
    expect(form.getByText(/5x de R\$\s?240,00 · última em dez\/2026/)).toBeInTheDocument()

    await user.click(form.getByRole('button', { name: 'Salvar parcelamento' }))

    // Faturas de ago, set e out (Nubank fecha 28, vence 5) já venceram em 19/11: nascem pagas.
    const row = await screen.findByRole('button', { name: /Geladeira/ })
    expect(within(row).getByText(/Nubank · 3 de 5 pagas/)).toBeInTheDocument()
    expect(within(row).getByText('termina em dez/2026')).toBeInTheDocument()
    await waitFor(async () => {
      const plan = (await api.listInstallments()).find((s) => s.plan.title === 'Geladeira')
      expect(plan).toMatchObject({ totalCount: 5, paidCount: 3, remainingCents: 48000, firstMonth: '2026-08', lastMonth: '2026-12' })
    })
  })
})
