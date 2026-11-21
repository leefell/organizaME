import { motion, type PanInfo } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import type { Story } from '@shared/types.ts'
import { useMarkStorySeen, useParserContext, usePayStatement, useUpdateTransaction } from '@/api/queries.ts'
import { usePrefersReducedMotion } from '@/lib/useMediaQuery.ts'
import { fade, gentle } from '@/motion/springs.ts'
import { storyPages } from './pages.ts'

const PAGE_MS = 5000
const HOLD_MS = 200

type ActionState = 'idle' | 'working' | 'done' | 'error'

/**
 * Visualizador em tela cheia (spec 5.3): toque à direita avança, à esquerda
 * volta, segurar pausa, arrastar para baixo fecha. Abre com transição
 * compartilhada do anel (layoutId); com reduced-motion, fade.
 */
export function StoryViewer({
  stories,
  startIndex,
  onClose,
}: {
  stories: Story[]
  startIndex: number
  onClose: (lastKey: string | undefined) => void
}) {
  const pages = useMemo(() => storyPages(stories), [stories])
  const firstPage = Math.max(0, pages.findIndex((p) => p.story.key === stories[startIndex]?.key))
  const [index, setIndex] = useState(firstPage)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [actions, setActions] = useState<Record<string, ActionState>>({})
  const reduce = usePrefersReducedMotion()
  const markSeen = useMarkStorySeen()
  const navigate = useNavigate()
  const openedKey = stories[startIndex]?.key
  const page = pages[index]
  const story = page?.story
  const closeRef = useRef<HTMLButtonElement>(null)
  const press = useRef<{ t: number; x: number; y: number; timer: number } | null>(null)

  const close = useCallback(() => onClose(story?.key), [onClose, story?.key])
  const next = useCallback(() => {
    setProgress(0)
    setIndex((i) => {
      if (i + 1 >= pages.length) {
        queueMicrotask(close)
        return i
      }
      return i + 1
    })
  }, [pages.length, close])
  const prev = useCallback(() => {
    setProgress(0)
    setIndex((i) => Math.max(0, i - 1))
  }, [])

  // Marca como vista quando a história aparece.
  const { mutate: markSeenMutate } = markSeen
  useEffect(() => {
    if (story && !story.seen) markSeenMutate(story.key)
  }, [story, markSeenMutate])

  // Barra de progresso de 5 s por tela; pausa ao segurar ou durante a ação.
  const busy = story ? actions[story.key] === 'working' : false
  useEffect(() => {
    if (paused || busy) return
    const step = 50
    const id = window.setInterval(() => {
      setProgress((p) => {
        const n = p + step / PAGE_MS
        if (n >= 1) {
          queueMicrotask(next)
          return 1
        }
        return n
      })
    }, step)
    return () => window.clearInterval(id)
  }, [paused, busy, next, index])

  useEffect(() => {
    closeRef.current?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault()
        setPaused((p) => !p)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close, next, prev])

  function onPointerDown(e: RPointerEvent<HTMLDivElement>) {
    const timer = window.setTimeout(() => setPaused(true), HOLD_MS)
    press.current = { t: Date.now(), x: e.clientX, y: e.clientY, timer }
  }

  function onPointerUp(e: RPointerEvent<HTMLDivElement>) {
    const p = press.current
    press.current = null
    if (!p) return
    window.clearTimeout(p.timer)
    const held = Date.now() - p.t >= HOLD_MS
    const moved = Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 12
    setPaused(false)
    if (held || moved) return
    const width = e.currentTarget.getBoundingClientRect().width || window.innerWidth
    if (e.clientX - e.currentTarget.getBoundingClientRect().left < width / 3) prev()
    else next()
  }

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.y > 120 || info.velocity.y > 700) close()
  }

  if (!page || !story) return null
  const transition = reduce ? fade : gentle

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Histórias do dia"
      data-transition={reduce ? 'fade' : 'spring'}
      className="fixed inset-0 z-50 overflow-hidden"
      initial={reduce ? { opacity: 0 } : undefined}
      animate={reduce ? { opacity: 1 } : undefined}
      transition={transition}
    >
      <motion.div
        layoutId={reduce ? undefined : `story-${openedKey}`}
        transition={transition}
        drag={reduce ? false : 'y'}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={onDragEnd}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          if (press.current) window.clearTimeout(press.current.timer)
          press.current = null
          setPaused(false)
        }}
        className="absolute inset-0 flex touch-none flex-col select-none"
        style={{ background: `var(--story-fill-${story.colorIndex})`, color: `var(--on-story-${story.colorIndex})`, borderRadius: 0 }}
      >
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-gutter pt-[max(env(safe-area-inset-top),12px)] pb-[max(env(safe-area-inset-bottom),20px)]">
          {/* Barras de progresso, uma por tela. */}
          <div className="flex gap-1" aria-hidden="true">
            {pages.map((_, i) => (
              <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-pill" style={{ background: 'color-mix(in srgb, currentColor 30%, transparent)' }}>
                <span
                  className="block h-full rounded-pill"
                  style={{ width: `${(i < index ? 1 : i === index ? progress : 0) * 100}%`, background: 'currentColor' }}
                />
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-caption opacity-80">
              {index + 1} de {pages.length}
              {paused ? ' · pausada' : ''}
            </span>
            <button
              ref={closeRef}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={close}
              className="-mr-2 min-h-11 rounded-btn px-2 text-body-strong"
            >
              Fechar
            </button>
          </div>

          {/* Manchete e detalhe sempre nos dois terços de cima (área sólida no Neon 86). */}
          <div className="flex h-[58%] flex-col justify-center" aria-live="polite">
            <motion.p
              key={index}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={transition}
              className="text-story lg:text-story-lg"
            >
              {page.headline}
            </motion.p>
            {page.detail && <p className="mt-4 text-title font-normal opacity-90">{page.detail}</p>}
          </div>

          <div className="mt-auto">
            {page.showAction && story.action && (
              <StoryAction
                story={story}
                state={actions[story.key] ?? 'idle'}
                setState={(st) => setActions((a) => ({ ...a, [story.key]: st }))}
                onNavigate={(to) => {
                  close()
                  navigate(to)
                }}
              />
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  )
}

/** Ação da história com fundo sólido --surface (AA sobre o degradê do Neon 86). */
function StoryAction({
  story,
  state,
  setState,
  onNavigate,
}: {
  story: Story
  state: ActionState
  setState: (s: ActionState) => void
  onNavigate: (to: string) => void
}) {
  const action = story.action!
  const payload = action.payload
  const update = useUpdateTransaction()
  const pay = usePayStatement()
  const ctx = useParserContext()
  const stop = { onPointerDown: (e: RPointerEvent) => e.stopPropagation(), onPointerUp: (e: RPointerEvent) => e.stopPropagation() }
  const solid = 'min-h-11 rounded-btn bg-surface px-4 text-body-strong text-ink shadow-float disabled:opacity-60'

  async function run(fn: () => Promise<unknown>) {
    setState('working')
    try {
      await fn()
      setState('done')
    } catch {
      setState('error')
    }
  }

  if (state === 'done') {
    return (
      <p className={`${solid} inline-flex items-center`} role="status">
        Feito
      </p>
    )
  }

  if (action.type === 'open-month') {
    return (
      <button type="button" {...stop} className={`${solid} w-full`} onClick={() => onNavigate(`/mes/${String(payload.month ?? '')}`)}>
        {action.label}
      </button>
    )
  }

  if (action.type === 'mark-paid') {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          {...stop}
          disabled={state === 'working'}
          className={`${solid} w-full`}
          onClick={() =>
            run(() =>
              typeof payload.transactionId === 'string'
                ? update.mutateAsync({ id: payload.transactionId, status: 'paid' })
                : pay.mutateAsync({ paymentMethodId: String(payload.paymentMethodId), month: String(payload.month) }),
            )
          }
        >
          {state === 'working' ? 'Marcando…' : action.label}
        </button>
        {state === 'error' && <p className="text-caption">Não deu agora. Tente de novo.</p>}
      </div>
    )
  }

  // set-category: escolha rápida para os lançamentos sem categoria.
  const ids = Array.isArray(payload.transactionIds) ? (payload.transactionIds as string[]) : []
  const cats = (ctx.data?.categories ?? []).filter((c) => !c.archivedAt)
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-strong">{action.label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Categorias">
        {cats.map((c) => (
          <button
            key={c.id}
            type="button"
            {...stop}
            disabled={state === 'working'}
            onClick={() => run(() => Promise.all(ids.map((id) => update.mutateAsync({ id, categoryId: c.id }))))}
            className="min-h-11 rounded-pill bg-surface px-4 text-body-strong text-ink"
          >
            {c.name}
          </button>
        ))}
      </div>
      {state === 'error' && <p className="text-caption">Não deu agora. Tente de novo.</p>}
    </div>
  )
}
