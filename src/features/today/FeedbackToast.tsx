import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useSpring } from '@/motion/springs.ts'

export interface Feedback {
  id: string
  message: string
  onUndo: () => void
}

const MESSAGE_MS = 2000
const UNDO_MS = 5000

/**
 * Retorno logo após lançar: a frase ("Comer fora: sobram R$ 36") fica 2 s e
 * o "Desfazer" fica 5 s. Anunciado para leitor de tela (role=status).
 */
export function FeedbackToast({ feedback, onDone }: { feedback: Feedback | null; onDone: () => void }) {
  const spring = useSpring('gentle')
  // Guarda o id cujo texto já sumiu; um retorno novo volta a mostrar a frase.
  const [hiddenFor, setHiddenFor] = useState<string | null>(null)
  const showMessage = !!feedback && hiddenFor !== feedback.id

  useEffect(() => {
    if (!feedback) return
    const a = setTimeout(() => setHiddenFor(feedback.id), MESSAGE_MS)
    const b = setTimeout(onDone, UNDO_MS)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [feedback, onDone])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),12px)+76px)] z-40 flex justify-center px-gutter">
      <div role="status" aria-live="polite" className="contents">
        <AnimatePresence>
          {feedback && (
            <motion.div
              key={feedback.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={spring}
              className="pointer-events-auto flex items-center gap-1 rounded-pill bg-ink py-1 pr-1 pl-4 text-bg shadow-float"
            >
              <AnimatePresence initial={false} mode="popLayout">
                {showMessage && (
                  <motion.span
                    key="msg"
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="pr-2 text-body-strong whitespace-nowrap"
                  >
                    {feedback.message}
                  </motion.span>
                )}
              </AnimatePresence>
              <motion.button
                layout
                type="button"
                onClick={() => {
                  feedback.onUndo()
                  onDone()
                }}
                className="min-h-11 rounded-pill px-3 text-body-strong text-bg underline decoration-1 underline-offset-4"
              >
                Desfazer
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
