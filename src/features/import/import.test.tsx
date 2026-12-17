import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@/test/render.tsx'

const fatura = [
  'date,title,amount',
  '2026-11-03,Mercado Bom Preço,231.47',
  '2026-11-05,Loja Fictícia Móveis - Parcela 2/6,149.90',
  '2026-11-07,Estorno de "Loja Exemplo",-59.90',
  '2026-11-10,Pagamento recebido,-850.00',
  '2026-11-12,Juros de mora,4.12',
].join('\n')

describe('Importar do Nubank', () => {
  it('lê a fatura, sugere cartão, fatura e categoria, e importa só o marcado; reimportar não duplica', async () => {
    const user = userEvent.setup()
    const { api } = renderApp('/importar')
    const input = await screen.findByLabelText('Escolher arquivo')
    const file = new File([fatura], 'Nubank_2026-12-05.csv', { type: 'text/csv' })
    await user.upload(input, file)

    expect(await screen.findByText('Fatura do cartão Nubank (CSV)')).toBeInTheDocument()
    expect(screen.getByLabelText('Cartão')).toHaveDisplayValue('Nubank')
    expect(screen.getByLabelText('Fatura de (mês do vencimento)')).toHaveValue('2026-12')
    expect(screen.getByLabelText('Categoria de Mercado Bom Preço')).toHaveDisplayValue(/Mercado/)
    expect(screen.getByRole('checkbox', { name: /Pagamento recebido/ })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: /Juros de mora/ })).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Importar 3 lançamentos' }))
    expect(await screen.findByText(/3 lançamentos importados/)).toBeInTheDocument()

    const txs = api.mock.state().transactions.filter((t) => t.clientId?.startsWith('nu-cartao:'))
    expect(txs.map((t) => [t.title, t.kind, t.amountCents, t.statementMonth, t.categoryId])).toEqual([
      ['Mercado Bom Preço', 'expense', 23147, '2026-12', 'mercado'],
      ['Loja Fictícia Móveis (2/6)', 'expense', 14990, '2026-12', null],
      ['Estorno de "Loja Exemplo"', 'income', 5990, '2026-12', null],
    ])
    expect(txs[2]!.adjustment).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Importar 3 lançamentos' }))
    const status = await screen.findByRole('status')
    await waitFor(() => expect(within(status).getByText(/Nada novo/)).toBeInTheDocument())
    expect(api.mock.state().transactions.filter((t) => t.clientId?.startsWith('nu-cartao:'))).toHaveLength(3)
  })
})
