import type { ApiClient } from './client.ts'
import { createHttpApi } from './http.ts'

/** `npm run dev:mock` (mode mock) ou VITE_API=mock usam o adaptador em memória. */
export const usingMock = import.meta.env.MODE === 'mock' || import.meta.env.VITE_API === 'mock'

export async function loadApi(): Promise<ApiClient> {
  if (usingMock) {
    // Import dinâmico: o mock (e os dados de exemplo) ficam fora do bundle de produção.
    const { createMockApi } = await import('./mock.ts')
    return createMockApi(undefined, { latencyMs: 180 })
  }
  return createHttpApi()
}
