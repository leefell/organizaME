/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { THEMES, THEME_NAMES, type ThemeName, type ThemeTokens } from './themes.ts'

const css = readFileSync(resolve(process.cwd(), 'src/theme/tokens.css'), 'utf8')

function luminance(hex: string): number {
  const n = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!)
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Lê as declarações `--x: valor` de todos os blocos cujo seletor menciona o tema. */
function cssVarsFor(theme: ThemeName): Record<string, string> {
  const out: Record<string, string> = {}
  const blockRe = /([^{}]+)\{([^{}]*)\}/g
  for (const m of css.matchAll(blockRe)) {
    const selector = m[1]!
    if (!selector.includes(`[data-theme='${theme}']`)) continue
    for (const d of m[2]!.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[d[1]!] = d[2]!.trim()
  }
  return out
}

describe('contraste WCAG AA (≥ 4.5) em cada tema', () => {
  for (const name of THEME_NAMES) {
    const t = THEMES[name]
    it(`${name}: tintas sobre fundo e superfície`, () => {
      for (const bg of [t.bg, t.surface]) {
        expect(contrast(t.ink, bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(t['ink-soft'], bg)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(t['accent-ink'], bg)).toBeGreaterThanOrEqual(4.5)
      }
      expect(contrast(t['on-accent'], t.accent)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.expense, t.bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.expense, t.surface)).toBeGreaterThanOrEqual(4.5)
    })
    it(`${name}: texto de cada história sobre a sua cor`, () => {
      t.stories.forEach((s) => expect(contrast(s.ink, s.bg), s.bg).toBeGreaterThanOrEqual(4.5))
    })
  }
})

describe('histórias do Neon 86 (degradê só no terço de baixo)', () => {
  const vars = cssVarsFor('neon86')
  it('cada --story-fill fica sólido até 66,67% e só depois vira violeta', () => {
    for (let i = 0; i < 5; i++) {
      expect(vars[`story-fill-${i}`]).toBe(`linear-gradient(180deg, var(--story-${i}) 66.67%, rgb(123 47 247 / 0.7))`)
    }
  })
  it('botão de ação da história (fundo --surface, texto --ink) passa AA em todo tema', () => {
    for (const name of THEME_NAMES) expect(contrast(THEMES[name].ink, THEMES[name].surface)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('tokens.css e themes.ts não divergem', () => {
  const keys: (keyof Omit<ThemeTokens, 'stories'>)[] = [
    'bg', 'surface', 'surface-2', 'ink', 'ink-soft', 'line', 'accent', 'on-accent', 'accent-ink', 'shadow',
  ]
  for (const name of THEME_NAMES) {
    it(name, () => {
      const vars = cssVarsFor(name)
      for (const k of keys) expect(vars[k]?.toLowerCase(), `--${k}`).toBe(THEMES[name][k].toLowerCase())
      THEMES[name].stories.forEach((s, i) => {
        expect(vars[`story-${i}`]?.toLowerCase()).toBe(s.bg.toLowerCase())
        expect(vars[`on-story-${i}`]?.toLowerCase()).toBe(s.ink.toLowerCase())
      })
    })
  }
})
