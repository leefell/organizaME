import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { NumberDisplay } from './NumberDisplay.tsx'
import { Sheet } from './Sheet.tsx'
import { formatBRL, shiftMonth, todayIn } from '@/lib/format.ts'

describe('format', () => {
  it('formatBRL segue o contrato de shared/money', () => {
    expect(formatBRL(128400)).toBe('R$ 1.284,00')
    expect(formatBRL(128400, { hideZeroCents: true })).toBe('R$ 1.284')
    expect(formatBRL(1840)).toBe('R$ 18,40')
    expect(formatBRL(5)).toBe('R$ 0,05')
    expect(formatBRL(123456789)).toBe('R$ 1.234.567,89')
    expect(formatBRL(-3200)).toBe('-R$ 32,00')
  })
  it('todayIn usa o fuso de São Paulo (23h30 ainda é hoje)', () => {
    expect(todayIn('America/Sao_Paulo', new Date('2026-11-20T02:30:00Z'))).toBe('2026-11-19')
  })
  it('shiftMonth atravessa o ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })
})

describe('NumberDisplay', () => {
  it('despesa leva "−", receita "+" e o leitor de tela ouve por extenso', () => {
    const { rerender } = render(<NumberDisplay cents={3200} kind="expense" />)
    expect(screen.getByText('menos R$ 32,00')).toBeInTheDocument()
    rerender(<NumberDisplay cents={500000} kind="income" />)
    expect(screen.getByText('mais R$ 5.000,00')).toBeInTheDocument()
  })
})

function SheetHarness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Abrir</button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Editar lançamento">
        <input aria-label="Título" />
      </Sheet>
    </>
  )
}

describe('Sheet', () => {
  it('abre como diálogo nomeado, foca o painel e fecha com Esc devolvendo o foco', async () => {
    const user = userEvent.setup()
    render(<SheetHarness />)
    const trigger = screen.getByRole('button', { name: 'Abrir' })
    await user.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Editar lançamento' })
    expect(dialog).toBeInTheDocument()
    expect(dialog.contains(document.activeElement)).toBe(true)
    await user.keyboard('{Escape}')
    await screen.findByRole('button', { name: 'Abrir' })
    expect(trigger).toHaveFocus()
  })
})
