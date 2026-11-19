import { describe, expect, it } from 'vitest'
import { testApp } from './test-utils.ts'

describe('app base', () => {
  it('GET /api/health → 200', async () => {
    const { app } = await testApp()
    const res = await app.request('/api/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })

  it('rota desconhecida → 404 com corpo de erro do contrato', async () => {
    const { app } = await testApp()
    const res = await app.request('/api/nao-existe')
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not_found' })
  })
})
