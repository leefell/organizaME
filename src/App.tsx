import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { useState } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { ApiContext } from '@/api/api-context.ts'
import type { ApiClient } from '@/api/client.ts'
import { createQueryClient } from '@/api/query-client.ts'
import { ClockContext } from '@/lib/clock.ts'
import { routes } from '@/routes.tsx'
import { ThemeProvider } from '@/theme/ThemeProvider.tsx'

// Data router criado uma vez, fora da árvore (recomendação do React Router 8).
const router = createBrowserRouter(routes)
const realClock = () => new Date()

/** Provedores do app (API, cache, relógio, tema, movimento). Os testes usam o mesmo. */
export function AppProviders({
  api,
  queryClient,
  now = realClock,
  children,
}: {
  api: ApiClient
  queryClient: QueryClient
  now?: () => Date
  children: React.ReactNode
}) {
  return (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={queryClient}>
        <ClockContext.Provider value={now}>
          <ThemeProvider>
            {/* reducedMotion="user": com prefers-reduced-motion, o motion desliga transformações. */}
            <MotionConfig reducedMotion="user">{children}</MotionConfig>
          </ThemeProvider>
        </ClockContext.Provider>
      </QueryClientProvider>
    </ApiContext.Provider>
  )
}

export function App({ api, now }: { api: ApiClient; now?: () => Date }) {
  const [queryClient] = useState(createQueryClient)
  return (
    <AppProviders api={api} queryClient={queryClient} now={now}>
      <RouterProvider router={router} />
    </AppProviders>
  )
}
