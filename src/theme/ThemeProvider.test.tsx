import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider } from './ThemeProvider.tsx'
import { useTheme } from './theme-context.ts'

function Probe() {
  const { theme, resolved, setTheme } = useTheme()
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved">{resolved}</span>
      <button onClick={() => setTheme('neon86')}>neon</button>
      <button onClick={() => setTheme('system')}>sistema</button>
    </div>
  )
}

function mockDark(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((q: string) => ({
      matches: q.includes('dark') ? matches : false,
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.theme
  })
  afterEach(() => vi.unstubAllGlobals())

  it('setTheme("neon86") aplica data-theme no <html> e persiste em om:theme', () => {
    mockDark(false)
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    act(() => screen.getByText('neon').click())
    expect(document.documentElement.dataset.theme).toBe('neon86')
    expect(localStorage.getItem('om:theme')).toBe('neon86')
  })

  it('"system" segue prefers-color-scheme entre Leite e Pimenta', () => {
    mockDark(true)
    localStorage.setItem('om:theme', 'system')
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('theme')).toHaveTextContent('system')
    expect(screen.getByTestId('resolved')).toHaveTextContent('pimenta')
    expect(document.documentElement.dataset.theme).toBe('pimenta')
  })

  it('meta theme-color: tema escolhido pinta os dois metas; "system" devolve Leite/Pimenta', () => {
    mockDark(false)
    localStorage.setItem('om:theme', 'system')
    document.head.innerHTML =
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#FAF8F5">' +
      '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#000000">'
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    const colors = () => Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')).map((m) => m.content)
    expect(colors()).toEqual(['#FAF8F5', '#000000'])
    act(() => screen.getByText('neon').click())
    expect(colors()).toEqual(['#1A0B2E', '#1A0B2E'])
    act(() => screen.getByText('sistema').click())
    expect(colors()).toEqual(['#FAF8F5', '#000000'])
  })

  it('lê o tema salvo e ignora valor inválido', () => {
    mockDark(false)
    localStorage.setItem('om:theme', 'neon86')
    const { unmount } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('resolved')).toHaveTextContent('neon86')
    unmount()
    localStorage.setItem('om:theme', 'musgo') // tema removido vira Pimenta
    const second = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('resolved')).toHaveTextContent('pimenta')
    second.unmount()
    localStorage.setItem('om:theme', 'roxo') // inválido (ou nada salvo) vira o padrão escuro
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('resolved')).toHaveTextContent('pimenta')
  })
})
