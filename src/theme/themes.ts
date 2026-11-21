/**
 * Valores dos tokens de cada tema, copiados de docs/design/tokens.md.
 * O CSS de verdade vive em tokens.css; este arquivo existe para os testes de
 * contraste e de paridade (tokens.test.ts garante que os dois não divergem)
 * e para a cor do `<meta name="theme-color">`. Um 'musgo' antigo guardado no
 * aparelho passa por `normalizeTheme` e vira 'pimenta'.
 */
export type ThemeName = 'leite' | 'pimenta' | 'neon86'
export type ThemePreference = ThemeName | 'system'

export const THEME_NAMES: readonly ThemeName[] = ['pimenta', 'neon86', 'leite']
export const THEME_PREFERENCES: readonly ThemePreference[] = ['system', 'pimenta', 'neon86', 'leite']

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Seguir o sistema',
  pimenta: 'Pimenta',
  neon86: 'Neon 86',
  leite: 'Leite',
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
  /** Cor do valor de despesa e dos alertas (no Leite e no Neon é a própria tinta). */
  expense: string
  shadow: string
  stories: readonly { bg: string; ink: string }[]
}

export const THEMES: Record<ThemeName, ThemeTokens> = {
  leite: {
    bg: '#FAF8F5',
    surface: '#FFFFFF',
    'surface-2': '#F0ECE6',
    ink: '#1A1A1A',
    'ink-soft': '#5C5853',
    line: '#E7E2DA',
    accent: '#C8431F',
    'on-accent': '#FFFFFF',
    'accent-ink': '#A8381A',
    expense: '#1A1A1A',
    shadow: 'rgba(26,26,26,.18)',
    stories: [
      { bg: '#C8431F', ink: '#FFF6EC' }, // Tomate
      { bg: '#F2A541', ink: '#23301A' }, // Manga
      { bg: '#E86F8E', ink: '#2A1020' }, // Goiaba
      { bg: '#4F6B2A', ink: '#FFF6EC' }, // Oliva
      { bg: '#4A4E9C', ink: '#FFF6EC' }, // Mirtilo
    ],
  },
  pimenta: {
    bg: '#000000',
    surface: '#111111',
    'surface-2': '#1C1C1C',
    ink: '#F4F1EA',
    'ink-soft': '#A8A39A',
    line: '#262626',
    accent: '#4ADE80',
    'on-accent': '#000000',
    'accent-ink': '#4ADE80',
    expense: '#FF5C52',
    shadow: 'rgba(0,0,0,.8)',
    stories: [
      { bg: '#E5383B', ink: '#000000' }, // Malagueta
      { bg: '#4ADE80', ink: '#000000' }, // Jalapeño
      { bg: '#FF8A1F', ink: '#000000' }, // Habanero
      { bg: '#FFD23F', ink: '#000000' }, // Cambuci
      { bg: '#9D1F3A', ink: '#FFF4EC' }, // Caiena
    ],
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
    expense: '#FFE9F6',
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

/** Tema de quem ainda não escolheu: o escuro padrão. */
export const DEFAULT_THEME: ThemePreference = 'pimenta'

/** 'musgo' (removido) vira 'pimenta'; valor desconhecido vira o padrão. */
export function normalizeTheme(v: unknown): ThemePreference {
  if (v === 'musgo') return 'pimenta'
  return isThemePreference(v) ? v : DEFAULT_THEME
}

export function isThemePreference(v: unknown): v is ThemePreference {
  return typeof v === 'string' && (THEME_PREFERENCES as readonly string[]).includes(v)
}

export function resolveTheme(pref: ThemePreference, prefersDark: boolean): ThemeName {
  if (pref === 'system') return prefersDark ? 'pimenta' : 'leite'
  return pref
}
