import type { Settings } from '@shared/types.ts'

/**
 * Valores dos tokens de cada tema, copiados de docs/design/tokens.md.
 * O CSS de verdade vive em tokens.css; este arquivo existe para os testes de
 * contraste e de paridade (tokens.test.ts garante que os dois não divergem)
 * e para a cor do `<meta name="theme-color">`.
 */
export type ThemePreference = Settings['theme']
export type ThemeName = Exclude<ThemePreference, 'system'>

export const THEME_NAMES: readonly ThemeName[] = ['leite', 'musgo', 'neon86']
export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'leite', 'musgo', 'neon86']

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Seguir o sistema',
  leite: 'Leite',
  musgo: 'Musgo',
  neon86: 'Neon 86',
}

export interface ThemeTokens {
  bg: string
  surface: string
  'surface-2': string
  ink: string
  'ink-soft': string
  line: string
  accent: string
  'on-accent': string
  'accent-ink': string
  shadow: string
  stories: readonly { bg: string; ink: string }[]
}

const earthStories = [
  { bg: '#C8431F', ink: '#FFF6EC' }, // Tomate
  { bg: '#F2A541', ink: '#23301A' }, // Manga
  { bg: '#E86F8E', ink: '#2A1020' }, // Goiaba
  { bg: '#4F6B2A', ink: '#FFF6EC' }, // Oliva
  { bg: '#4A4E9C', ink: '#FFF6EC' }, // Mirtilo
] as const

export const THEMES: Record<ThemeName, ThemeTokens> = {
  leite: {
    bg: '#FBEEE4',
    surface: '#FFF8F2',
    'surface-2': '#F4E1D3',
    ink: '#23301A',
    'ink-soft': '#5E6650',
    line: '#E8D3C3',
    accent: '#C8431F',
    'on-accent': '#FFF8F2',
    'accent-ink': '#A8381A',
    shadow: 'rgba(35,48,26,.25)',
    stories: earthStories,
  },
  musgo: {
    bg: '#172012',
    surface: '#1F2A18',
    'surface-2': '#2A3722',
    ink: '#F6EBDD',
    'ink-soft': '#B5BBA4',
    line: '#34422B',
    accent: '#F2A541',
    'on-accent': '#23301A',
    'accent-ink': '#F2A541',
    shadow: 'rgba(0,0,0,.5)',
    stories: earthStories,
  },
  neon86: {
    bg: '#1A0B2E',
    surface: '#26113F',
    'surface-2': '#341A55',
    ink: '#FFE9F6',
    'ink-soft': '#C9A6D9',
    line: '#45246A',
    accent: '#FF3EA5',
    'on-accent': '#1A0B2E',
    'accent-ink': '#FF3EA5',
    shadow: 'rgba(255,62,165,.25)',
    stories: [
      { bg: '#FF3EA5', ink: '#1A0B2E' }, // Rosa
      { bg: '#FF8A3D', ink: '#1A0B2E' }, // Pôr do sol
      { bg: '#7B2FF7', ink: '#FFE9F6' }, // Violeta
      { bg: '#00D1C1', ink: '#1A0B2E' }, // Água
      { bg: '#FFC94A', ink: '#1A0B2E' }, // Ouro
    ],
  },
}

export function isThemePreference(v: unknown): v is ThemePreference {
  return typeof v === 'string' && (THEME_PREFERENCES as readonly string[]).includes(v)
}

export function resolveTheme(pref: ThemePreference, prefersDark: boolean): ThemeName {
  if (pref === 'system') return prefersDark ? 'musgo' : 'leite'
  return pref
}
