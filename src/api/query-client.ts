import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isApiError } from './client.ts'
import { qk } from './queries.ts'

/**
 * QueryClient do app. Qualquer 401 (sessão expirou no meio do uso) marca a
 * sessão como inválida; a casca então leva para /entrar. O rascunho do campo
 * de lançamento fica em localStorage e volta depois do login.
 */
export function createQueryClient(): QueryClient {
  const onError = (e: unknown) => {
    if (isApiError(e, 401)) qc.setQueryData(qk.me, false)
  }
  const qc: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, e) => !isApiError(e) || (e.status >= 500 && count < 2) || (e.status === 0 && count < 2),
      },
    },
  })
  return qc
}
