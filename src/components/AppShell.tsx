import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router'
import { OfflineSync } from '@/api/OfflineSync.tsx'
import { useSession } from '@/api/queries.ts'
import { useCurrentMonth } from '@/lib/clock.ts'

const linkClass = (isActive: boolean) =>
  `inline-flex min-h-11 items-center px-2 text-body ${isActive ? 'text-ink font-semibold' : 'text-ink-soft'}`

/**
 * Casca das telas autenticadas: navegação curta em texto no topo (o rodapé
 * é do campo de lançamento) e o conteúdo numa coluna que cresce no desktop.
 * Sem sessão (inclusive se ela expirar no meio do uso), vai para /entrar
 * lembrando de onde veio.
 */
export function AppShell() {
  const session = useSession()
  const location = useLocation()
  const month = useCurrentMonth()

  if (session.data === false) {
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />
  }
  if (session.data === undefined) {
    return <div className="min-h-dvh" aria-busy="true" />
  }

  const inMonth = location.pathname === '/mes' || location.pathname.startsWith('/mes/')

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-btn focus:bg-surface focus:px-4 focus:py-2"
      >
        Pular para o conteúdo
      </a>
      <header className="flex items-center justify-between px-gutter pt-[max(env(safe-area-inset-top),12px)] lg:px-8">
        {/* Abaixo de 400 px a marca sai para os quatro links caberem. */}
        <span className="hidden text-body-strong min-[400px]:inline">organizaME</span>
        <nav aria-label="Principal" className="-mr-2 ml-auto flex gap-0.5 min-[400px]:gap-1">
          <NavLink to="/" end className={({ isActive }) => linkClass(isActive)}>
            Hoje
          </NavLink>
          {/* Ativo em qualquer /mes/AAAA-MM, não só no mês atual. */}
          <Link to={`/mes/${month}`} className={linkClass(inMonth)} aria-current={inMonth ? 'page' : undefined}>
            Mês
          </Link>
          <NavLink to="/caixinhas" className={({ isActive }) => linkClass(isActive)}>
            Caixinhas
          </NavLink>
          <NavLink to="/ajustes" className={({ isActive }) => linkClass(isActive)}>
            Ajustes
          </NavLink>
        </nav>
      </header>
      <OfflineSync />
      <main id="conteudo" className="flex flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  )
}
