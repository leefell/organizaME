import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { fade, gentle } from '@/motion/springs.ts'
import { DESKTOP_QUERY, useMediaQuery, usePrefersReducedMotion } from '@/lib/useMediaQuery.ts'

export interface SheetProps {
  open: boolean
  onClose: () => void
  /** Título visível do painel; também nomeia o diálogo para leitores de tela. */
  title: string
  children: ReactNode
  /** Rodapé fixo (ações). */
  footer?: ReactNode
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Bottom sheet no celular (cantos de cima com raio 28, arrastar para baixo
 * fecha) e painel lateral no desktop. Abre e fecha com a mola `gentle`.
 */
export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const reduce = usePrefersReducedMotion()
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const dragControls = useDragControls()
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  // Foco: entra no painel, fica preso nele (Tab circula), volta ao gatilho ao fechar.
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel)?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const firstEl = items[0]!
      const lastEl = items[items.length - 1]!
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      previous?.focus?.()
    }
  }, [open])

  const transition = reduce ? fade : gentle
  const hidden = reduce ? { opacity: 0 } : desktop ? { x: '100%' } : { y: '100%' }
  const shown = reduce ? { opacity: 1 } : desktop ? { x: 0 } : { y: 0 }

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.y > 120 || info.velocity.y > 600) onClose()
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-[rgb(0_0_0/0.4)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={fade}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={hidden}
            animate={shown}
            exit={hidden}
            transition={transition}
            drag={!desktop && !reduce ? 'y' : false}
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
            className={
              desktop
                ? 'absolute inset-y-0 right-0 flex w-[420px] flex-col bg-surface shadow-float outline-none'
                : 'absolute inset-x-0 bottom-0 flex max-h-[90dvh] flex-col rounded-t-sheet bg-surface shadow-float outline-none pb-[env(safe-area-inset-bottom)]'
            }
          >
            <div
              className={desktop ? 'px-6 pt-6 pb-2' : 'touch-none px-gutter pt-2 pb-2'}
              onPointerDown={desktop ? undefined : (e) => dragControls.start(e)}
            >
              {!desktop && <div className="mx-auto mb-3 h-1 w-10 rounded-pill bg-line" aria-hidden="true" />}
              <div className="flex items-center justify-between gap-4">
                <h2 id={titleId} className="text-title">
                  {title}
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="-mr-2 min-h-11 rounded-btn px-2 text-body text-accent-ink"
                >
                  Fechar
                </button>
              </div>
            </div>
            <div className={`flex-1 overflow-y-auto ${desktop ? 'px-6' : 'px-gutter'} pb-6`}>{children}</div>
            {footer && <div className={`border-t border-line ${desktop ? 'px-6' : 'px-gutter'} py-4`}>{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
