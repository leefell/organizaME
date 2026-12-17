import type { ApiClient } from './client.ts'
import { createHttpApi } from './http.ts'

/** `npm run dev:mock` (mode mock) ou VITE_API=mock usam o adaptador em memória. */
export const usingMock = import.meta.env.MODE === 'mock' || import.meta.env.VITE_API === 'mock'

/** Demonstração pública (`npm run build:demo`): mock, aviso fixo e relógio preso aos dados de exemplo. */
export const isDemo = import.meta.env.VITE_DEMO === '1'

export interface LoadedApi {
  api: ApiClient
  /** Relógio do app. Na demo, anda a partir do "hoje" dos dados de exemplo. */
  now?: () => Date
}

export async function loadApi(): Promise<LoadedApi> {
  if (usingMock) {
    // Import dinâmico: o mock (e os dados de exemplo) ficam fora do bundle de produção.
    const [{ createMockApi }, { demoClock }] = await Promise.all([import('./mock.ts'), import('./demo-clock.ts')])
    const now = isDemo ? demoClock() : undefined
    return { api: createMockApi(undefined, { latencyMs: 180, now }), now }
  }
  return { api: createHttpApi() }
}
