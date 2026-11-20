import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { formatBRL } from '@/lib/format.ts'
import { renderApp } from '@/test/render.tsx'

describe('Mês', () => {
  it('dezembro mostra a fatura de dezembro do Nubank com o total certo do mock', async () => {
    const { api } = renderApp('/mes/2026-12')
    const faturas = await screen.findByRole('region', { name: 'Faturas' })
    const esperado = api.mock
      .state()
      .transactions.filter((t) => t.paymentMethodId === 'nubank' && t.statementMonth === '2026-12')
      .reduce((s, t) => s + t.amountCents, 0)
    expect(esperado).toBeGreaterThan(0)
    const item = within(faturas).getByText(/Fatura de dezembro · Nubank/).closest('li')!
    expect(item).toHaveTextContent(formatBRL(esperado))
  })
})

describe('Pagar fatura', () => {
  it('paga sem confirmação e o Desfazer volta as compras para pendente', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    const { api } = renderApp('/mes/2026-12')
    const faturas = await screen.findByRole('region', { name: 'Faturas' })
    const daFatura = () => api.mock.state().transactions.filter((t) => t.paymentMethodId === 'nubank' && t.statementMonth === '2026-12')
    const pendentesAntes = daFatura().filter((t) => t.status === 'pending').map((t) => t.id)
    expect(pendentesAntes.length).toBeGreaterThan(0)

    await user.click(within(faturas).getByRole('button', { name: 'Pagar fatura' }))
    expect(await screen.findByText('Fatura de dezembro paga')).toBeInTheDocument()
    expect(daFatura().every((t) => t.status === 'paid')).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(daFatura().filter((t) => t.status === 'pending').map((t) => t.id).sort()).toEqual([...pendentesAntes].sort()))
  })
})
