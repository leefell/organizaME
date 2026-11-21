import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ApiContext } from './api-context.ts'
import { createMockApi } from './mock.ts'
import { useCreateEntry, useMonth, useSession } from './queries.ts'
import { createSeed } from './seed.ts'
import type { ParsedEntry } from '@shared/types.ts'

function setup(latencyMs = 0) {
  const api = createMockApi(createSeed(), { now: () => new Date('2026-11-19T15:00:00Z'), latencyMs })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  )
  return { api, qc, wrapper }
}

const parsed: ParsedEntry = {
  amountCents: 3200, kind: 'expense', date: '2026-11-19', title: 'Almoço', categoryId: 'comer-fora',
  suggestions: ['comer-fora'], confidence: 'high', paymentMethodId: 'pix', installments: null,
}

describe('queries', () => {
  it('useSession: true com sessão, false com 401', async () => {
    const { api, wrapper } = setup()
    const a = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(a.result.current.data).toBe(true))
    api.mock.setAuthenticated(false)
    const b = renderHook(() => useSession(), { wrapper: setupWrapperWith(api) })
    await waitFor(() => expect(b.result.current.data).toBe(false))
  })

  it('useCreateEntry insere otimista no mês na hora e confirma depois', async () => {
    const { wrapper } = setup(30)
    const { result } = renderHook(() => ({ month: useMonth('2026-11'), create: useCreateEntry() }), { wrapper })
    await waitFor(() => expect(result.current.month.data).toBeDefined())
    const before = result.current.month.data!.transactions.length
    const freeBefore = result.current.month.data!.totals.freeCents

    act(() => result.current.create.mutate({ text: '32 almoço', clientId: 'otm-1', parsed }))
    await waitFor(() =>
      expect(result.current.month.data!.transactions.some((t) => t.id === 'optimistic:otm-1')).toBe(true),
    )
    expect(result.current.month.data!.totals.freeCents).toBe(freeBefore - 3200)

    await waitFor(() => expect(result.current.create.isSuccess).toBe(true))
    await waitFor(() =>
      expect(result.current.month.data!.transactions.some((t) => t.clientId === 'otm-1' && !t.id.startsWith('optimistic:'))).toBe(true),
    )
    expect(result.current.month.data!.transactions.length).toBe(before + 1)
  })

  it('useCreateEntry desfaz a inserção otimista se o servidor recusar', async () => {
    const { api, wrapper } = setup(30)
    const { result } = renderHook(() => ({ month: useMonth('2026-11'), create: useCreateEntry() }), { wrapper })
    await waitFor(() => expect(result.current.month.data).toBeDefined())
    const before = result.current.month.data!.transactions.length
    api.mock.setAuthenticated(false)
    act(() => result.current.create.mutate({ text: '32 almoço', clientId: 'otm-2', parsed }))
    await waitFor(() => expect(result.current.create.isError).toBe(true))
    expect(result.current.month.data!.transactions.length).toBe(before)
  })
})

function setupWrapperWith(api: ReturnType<typeof createMockApi>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  )
}

describe('rollback otimista com dois envios em voo', () => {
  it('se o primeiro falha, o otimista do segundo (ainda em voo) continua na lista', async () => {
    const { wrapper } = setup(60)
    const { result } = renderHook(() => ({ month: useMonth('2026-11'), a: useCreateEntry(), b: useCreateEntry() }), { wrapper })
    await waitFor(() => expect(result.current.month.data).toBeDefined())
    // a: sem valor (422); b: válido. b entra depois do snapshot de a.
    act(() => result.current.a.mutate({ text: 'almoço', clientId: 'bad-1', parsed: { ...parsed, title: 'Ruim' } }))
    await waitFor(() => expect(result.current.month.data!.transactions.some((t) => t.id === 'optimistic:bad-1')).toBe(true))
    act(() => result.current.b.mutate({ text: '32 almoço', clientId: 'ok-1', parsed }))
    await waitFor(() => expect(result.current.month.data!.transactions.some((t) => t.id === 'optimistic:ok-1')).toBe(true))
    await waitFor(() => expect(result.current.a.isError).toBe(true))
    const ids = result.current.month.data!.transactions.map((t) => t.clientId)
    expect(ids).not.toContain('bad-1')
    expect(ids).toContain('ok-1')
  })
})
