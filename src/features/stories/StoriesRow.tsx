import { motion } from 'motion/react'
import { useRef, useState } from 'react'
import type { Story } from '@shared/types.ts'
import { useStories } from '@/api/queries.ts'
import { STORY_ICONS, STORY_LABELS } from './pages.ts'
import { StoryViewer } from './StoryViewer.tsx'

/**
 * Anéis no topo de Hoje (spec 5.3). Coloridos enquanto não vistos, cinza
 * depois. Nada abre sozinho: só o toque abre o visualizador. Sem histórias,
 * sem anéis.
 */
export function StoriesRow() {
  const stories = useStories()
  const [opened, setOpened] = useState<{ list: Story[]; index: number } | null>(null)
  const triggers = useRef(new Map<string, HTMLButtonElement>())
  const list = stories.data ?? []
  if (list.length === 0 && !opened) return null

  function close(lastKey: string | undefined) {
    setOpened(null)
    // Devolve o foco ao anel da história em que o usuário parou.
    if (lastKey) requestAnimationFrame(() => triggers.current.get(lastKey)?.focus())
  }

  return (
    <>
      <nav aria-label="Histórias do dia" className="-mx-gutter mb-6 overflow-x-auto px-gutter [scrollbar-width:none]">
        <ul className="flex w-max gap-4">
          {list.map((s, i) => (
            <li key={s.key}>
              <button
                ref={(el) => {
                  if (el) triggers.current.set(s.key, el)
                  else triggers.current.delete(s.key)
                }}
                type="button"
                onClick={() => setOpened({ list, index: i })}
                aria-label={`${STORY_LABELS[s.kind]}: ${s.headline}${s.seen ? ' (vista)' : ' (nova)'}`}
                className="flex w-16 flex-col items-center gap-1.5"
              >
                <span className="relative grid size-16 place-items-center">
                  {/* Anel de 2,5 px: cor da história se nova (com brilho que pulsa), --line se vista. */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 rounded-pill border-[2.5px] ${s.seen ? 'border-line' : 'animate-ring-pulse'}`}
                    style={s.seen ? undefined : { borderColor: `var(--story-${s.colorIndex})`, boxShadow: 'var(--ring-glow)' }}
                  />
                  <motion.span
                    layoutId={`story-${s.key}`}
                    aria-hidden="true"
                    className="size-[52px]"
                    style={{ background: `var(--story-fill-${s.colorIndex})`, borderRadius: 9999, opacity: s.seen ? 0.55 : 1 }}
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute text-[24px] leading-none">
                    {STORY_ICONS[s.kind]}
                  </span>
                </span>
                <span className={`max-w-16 truncate text-caption ${s.seen ? 'text-ink-soft' : 'text-ink'}`}>{STORY_LABELS[s.kind]}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {opened && <StoryViewer stories={opened.list} startIndex={opened.index} onClose={close} />}
    </>
  )
}
