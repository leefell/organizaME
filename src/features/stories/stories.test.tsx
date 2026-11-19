import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from '@/test/render.tsx'

describe('Histórias', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('nada abre sozinho; abrir marca como vista e o anel fica cinza', async () => {
    const user = userEvent.setup()
    renderApp('/')
    const rings = await screen.findByRole('navigation', { name: 'Histórias do dia' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const first = within(rings).getAllByRole('button')[0]!
    expect(first).toHaveAccessibleName(/\(nova\)$/)
    await user.click(first)
    expect(screen.getByRole('dialog', { name: 'Histórias do dia' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(within(rings).getAllByRole('button')[0]).toHaveAccessibleName(/\(vista\)$/))
  })

  it('com reduced-motion a transição vira fade', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((q: string) => ({
        matches: q.includes('reduce'),
        media: q,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    )
    const user = userEvent.setup()
    renderApp('/')
    const rings = await screen.findByRole('navigation', { name: 'Histórias do dia' })
    await user.click(within(rings).getAllByRole('button')[0]!)
    expect(screen.getByRole('dialog', { name: 'Histórias do dia' })).toHaveAttribute('data-transition', 'fade')
  })
})
