import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { THEME_STORAGE_KEY, ThemeContext } from './theme-context.ts'
import { DEFAULT_THEME, THEMES, normalizeTheme, resolveTheme, type ThemeName, type ThemePreference } from './themes.ts'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function readStored(): ThemePreference {
  try {
    // Sem escolha salva, o padrão é o Pimenta (o dono não gosta de tema claro).
    const v = localStorage.getItem(THEME_STORAGE_KEY)
    return v === null ? DEFAULT_THEME : normalizeTheme(v)
  } catch {
    return DEFAULT_THEME
  }
}

function subscribeDark(cb: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {}
  const mq = window.matchMedia(DARK_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

function getDark() {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches
}

/**
 * index.html traz dois <meta name="theme-color">: um para o claro e um para o
 * escuro (media). Em "system" cada um volta à cor do seu tema (Leite/Pimenta);
 * com tema escolhido, os dois recebem o fundo desse tema, para a barra do
 * navegador acompanhar mesmo que o sistema esteja no modo oposto.
 */
function syncThemeColor(theme: ThemePreference, resolved: ThemeName) {
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  metas.forEach((meta) => {
    const dark = (meta.getAttribute('media') ?? '').includes('dark')
    meta.content = theme === 'system' ? THEMES[dark ? 'pimenta' : 'leite'].bg : THEMES[resolved].bg
  })
}

export function ThemeProvider({ children, initial }: { children: ReactNode; initial?: ThemePreference }) {
  const [theme, setThemeState] = useState<ThemePreference>(() => initial ?? readStored())
  const prefersDark = useSyncExternalStore(subscribeDark, getDark, () => false)
  const resolved = resolveTheme(theme, prefersDark)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = resolved
    syncThemeColor(theme, resolved)
  }, [theme, resolved])

  const setTheme = useCallback((t: ThemePreference) => {
    setThemeState(t)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, t)
    } catch {
      // Sem storage (aba privada): o tema vale só nesta sessão.
    }
  }, [])

  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
