import { createContext, useContext } from 'react'
import type { ThemeName, ThemePreference } from './themes.ts'

export interface ThemeContextValue {
  theme: ThemePreference
  resolved: ThemeName
  setTheme: (t: ThemePreference) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme precisa estar dentro de <ThemeProvider>')
  return ctx
}

export const THEME_STORAGE_KEY = 'om:theme'
