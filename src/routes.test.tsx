import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from './test/render.tsx'

describe('rotas', () => {
  it('/ mostra Hoje com Hoje ativo na navegação', async () => {
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Hoje' })).toHaveAttribute('aria-current', 'page')
  })

  it('/mes/2026-11 mostra novembro e as setas apontam para outubro e dezembro', async () => {
    renderApp('/mes/2026-11')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/novembro/)
    expect(screen.getByRole('link', { name: /Mês anterior/ })).toHaveAttribute('href', '/mes/2026-10')
    expect(screen.getByRole('link', { name: /Próximo mês/ })).toHaveAttribute('href', '/mes/2026-12')
  })

  it('"Mês" fica ativo em qualquer mês, não só no atual', async () => {
    renderApp('/mes/2026-10')
    expect(await screen.findByRole('link', { name: 'Mês' })).toHaveAttribute('aria-current', 'page')
  })

  it('mês inválido vai para o mês atual', async () => {
    const { router } = renderApp('/mes/2026-13')
    await screen.findByRole('heading', { level: 1 })
    expect(router.state.location.pathname).toMatch(/^\/mes\/\d{4}-\d{2}$/)
  })

  it('/ajustes mostra a escolha de tema', async () => {
    renderApp('/ajustes')
    expect(await screen.findByRole('radio', { name: 'Neon 86' })).toBeInTheDocument()
  })

  it('sem sessão, a casca leva para /entrar', async () => {
    const { api } = renderApp('/ajustes')
    api.mock.setAuthenticated(false)
    // a sessão foi lida antes; uma nova montagem já vê o 401
    const second = renderApp('/ajustes', { api })
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
    expect(second.router.state.location.pathname).toBe('/entrar')
  })
})
