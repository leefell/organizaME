import { describe, expect, it, vi } from 'vitest'
import { ApiError } from './client.ts'
import { createHttpApi } from './http.ts'

function fakeFetch(status: number, body?: unknown) {
  return vi.fn(async () =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

describe('createHttpApi', () => {
  it('envia JSON para /api com o cookie de sessão', async () => {
    const f = fakeFetch(201, { transactions: [], parsed: {}, feedback: {} })
    await createHttpApi('/api', f).createEntry({ text: '32 almoço', clientId: 'x' })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/entries')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('same-origin')
    expect(JSON.parse(String(init.body))).toEqual({ text: '32 almoço', clientId: 'x' })
  })

  it('204 resolve sem corpo', async () => {
    await expect(createHttpApi('/api', fakeFetch(204)).logout()).resolves.toBeUndefined()
  })

  it('erro vira ApiError com status e código do corpo', async () => {
    const err = await createHttpApi('/api', fakeFetch(422, { error: 'missing_amount' }))
      .createEntry({ text: 'almoço', clientId: 'y' })
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 422, code: 'missing_amount' })
  })

  it('falha de rede vira ApiError status 0', async () => {
    const f = vi.fn(async () => {
      throw new TypeError('offline')
    })
    await expect(createHttpApi('/api', f).me()).rejects.toMatchObject({ status: 0, code: 'network_error' })
  })

  it('codifica ids na URL', async () => {
    const f = fakeFetch(200, { archived: false })
    await createHttpApi('/api', f).deleteCategory('a/b')
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('/api/categories/a%2Fb')
  })
})
