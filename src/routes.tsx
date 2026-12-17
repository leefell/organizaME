import { Navigate, type RouteObject } from 'react-router'
import { AppShell } from '@/components/AppShell.tsx'
import { SetupPage, SignInPage } from '@/features/auth/AuthPages.tsx'
import { DevComponentsPage } from '@/features/dev/DevComponentsPage.tsx'
import { ImportPage } from '@/features/import/ImportPage.tsx'
import { InstallmentsPage } from '@/features/installments/InstallmentsPage.tsx'
import { MonthPage } from '@/features/month/MonthPage.tsx'
import { SavingsPage } from '@/features/savings/SavingsPage.tsx'
import { SettingsPage } from '@/features/settings/SettingsPage.tsx'
import { TodayPage } from '@/features/today/TodayPage.tsx'

/** Rotas do app. Exportadas como objeto para os testes montarem com createMemoryRouter. */
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'mes', element: <MonthPage /> },
      { path: 'mes/:month', element: <MonthPage /> },
      { path: 'parcelamentos', element: <InstallmentsPage /> },
      { path: 'caixinhas', element: <SavingsPage /> },
      { path: 'importar', element: <ImportPage /> },
      { path: 'ajustes/*', element: <SettingsPage /> },
      ...(import.meta.env.DEV ? [{ path: 'dev/componentes', element: <DevComponentsPage /> }] : []),
    ],
  },
  { path: 'entrar', element: <SignInPage /> },
  { path: 'configurar', element: <SetupPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
]
