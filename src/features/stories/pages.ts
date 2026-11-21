import type { Story, StoryKind } from '@shared/types.ts'

/** Rótulo curto embaixo de cada anel. */
export const STORY_LABELS: Record<StoryKind, string> = {
  due: 'Vence',
  statement: 'Fatura',
  yesterday: 'Ontem',
  'category-shift': 'Mudou',
  budget: 'Meta',
  wrapped: 'Resumo',
  streak: 'Sequência',
  review: 'Revisar',
}

/** Ícone curto dentro do anel, para dar leitura antes de abrir. */
export const STORY_ICONS: Record<StoryKind, string> = {
  due: '🧾',
  statement: '💳',
  yesterday: '📅',
  'category-shift': '📊',
  budget: '🎯',
  wrapped: '🎁',
  streak: '🔥',
  review: '🏷️',
}

/** Uma tela do visualizador. O "Wrapped" do dia 1º vira 3 telas da mesma história. */
export interface StoryPage {
  story: Story
  headline: string
  detail: string | null
  /** A ação aparece só na última tela da história. */
  showAction: boolean
}

function screensOf(s: Story): { headline: string; detail: string | null }[] | null {
  const raw = s.data.screens
  if (!Array.isArray(raw)) return null
  const out = raw.flatMap((x) =>
    x && typeof x === 'object' && typeof (x as { headline?: unknown }).headline === 'string'
      ? [{ headline: (x as { headline: string }).headline, detail: ((x as { detail?: unknown }).detail as string | null) ?? null }]
      : [],
  )
  return out.length ? out : null
}

export function storyPages(stories: Story[]): StoryPage[] {
  return stories.flatMap((story) => {
    const screens = screensOf(story)
    if (!screens) return [{ story, headline: story.headline, detail: story.detail, showAction: true }]
    return screens.map((sc, i) => ({ story, ...sc, showAction: i === screens.length - 1 }))
  })
}
