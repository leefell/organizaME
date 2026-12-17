import { useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router'
import { OfflineSync } from '@/api/OfflineSync.tsx'
import { isDemo } from '@/api/index.ts'
import { useSession } from '@/api/queries.ts'
import { DemoBanner } from '@/components/DemoBanner.tsx'
import { useCurrentMonth } from '@/lib/clock.ts'
import { useMediaQuery } from '@/lib/useMediaQuery.ts'

/** A partir daqui os cinco links cabem em linha; abaixo, Parcelamentos e Ajustes vão para "Mais". */
const WIDE_NAV_QUERY = '(min-width: 640px)'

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
  const wide = useMediaQuery(WIDE_NAV_QUERY)

  if (session.data === false) {
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />
  }
  if (session.data === undefined) {
    return <div className="min-h-dvh" aria-busy="true" />
  }

  const inMonth = location.pathname === '/mes' || location.pathname.startsWith('/mes/')
  const inMore = ['/parcelamentos', '/importar', '/ajustes'].some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`))

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-btn focus:bg-surface focus:px-4 focus:py-2"
      >
        Pular para o conteúdo
      </a>
      {isDemo && <DemoBanner />}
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
          {wide && (
            <NavLink to="/parcelamentos" className={({ isActive }) => linkClass(isActive)}>
              Parcelamentos
            </NavLink>
          )}
          <NavLink to="/caixinhas" className={({ isActive }) => linkClass(isActive)}>
            Caixinhas
          </NavLink>
          {wide && (
            <NavLink to="/importar" className={({ isActive }) => linkClass(isActive)}>
              Importar
            </NavLink>
          )}
          {wide ? (
            <NavLink to="/ajustes" className={({ isActive }) => linkClass(isActive)}>
              Ajustes
            </NavLink>
          ) : (
            <MoreMenu active={inMore} key={location.pathname} />
          )}
        </nav>
      </header>
      <OfflineSync />
      <main id="conteudo" className="flex flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  )
}

/**
 * "Mais" no celular estreito: Parcelamentos e Ajustes num menu curto.
 * Fecha com Esc, com toque fora e ao navegar (o `key` do pai remonta).
 */
function MoreMenu({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    function onPointer(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  const item = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center px-4 text-body ${isActive ? 'text-ink font-semibold' : 'text-ink'} hover:bg-surface-2`

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={linkClass(active)}
      >
        Mais
      </button>
      {open && (
        <ul id={menuId} className="absolute top-full right-0 z-40 mt-1 min-w-48 rounded-btn bg-surface py-1 shadow-float">
          <li>
            <NavLink to="/parcelamentos" className={item}>
              Parcelamentos
            </NavLink>
          </li>
          <li>
            <NavLink to="/importar" className={item}>
              Importar
            </NavLink>
          </li>
          <li>
            <NavLink to="/ajustes" className={item}>
              Ajustes
            </NavLink>
          </li>
        </ul>
      )}
    </div>
  )
}
