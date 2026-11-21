import { render } from '@testing-library/react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { AppProviders } from '@/App.tsx'
import { createMockApi, type MockApi } from '@/api/mock.ts'
import { createQueryClient } from '@/api/query-client.ts'
import { createSeed, type MockSeed } from '@/api/seed.ts'
import { routes } from '@/routes.tsx'
import { TEST_NOW } from './clock.ts'


export function renderApp(path = '/', opts: { api?: MockApi; seed?: MockSeed } = {}) {
  const api = opts.api ?? createMockApi(opts.seed ?? createSeed(), { now: TEST_NOW })
  const queryClient = createQueryClient()
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(
    <AppProviders api={api} queryClient={queryClient} now={TEST_NOW}>
      <RouterProvider router={router} />
    </AppProviders>,
  )
  return { ...utils, api, router, queryClient }
}
