import { motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import type { AssistantProposal } from '@shared/types.ts'
import { Button } from '@/components/Button.tsx'
import { useSpring } from '@/motion/springs.ts'

export type ProposalState = 'open' | 'applying' | 'applied' | 'cancelled' | 'failed'

export type ThreadItem =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; text: string; proposal: AssistantProposal | null; state: ProposalState; result?: string[]; error?: string }

interface Props {
  items: ThreadItem[]
  thinking: string | null
  onConfirm: (itemId: string) => void
  onCancel: (itemId: string) => void
  onClose: () => void
}

/**
 * Conversa curta com o assistente, acima do campo. Só da sessão (some ao
 * recarregar). Proposta de escrita aparece como lista do que vai mudar, e só
 * é aplicada com "Confirmar".
 */
export function AssistantThread({ items, thinking, onConfirm, onCancel, onClose }: Props) {
  const spring = useSpring('gentle')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [items, thinking])

  return (
    <motion.section
      aria-label="Assistente"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      className="mb-2 flex max-h-[45dvh] flex-col rounded-btn bg-surface shadow-float"
    >
      <div className="flex items-center justify-between border-b border-line py-1 pr-2 pl-4">
        <h2 className="text-caption text-ink-soft">Assistente</h2>
        <button type="button" onClick={onClose} className="min-h-11 px-2 text-caption text-accent-ink">
          Fechar conversa
        </button>
      </div>
      <div ref={scrollRef} className="flex flex-col gap-3 overflow-y-auto px-4 py-3" aria-live="polite">
        {items.map((item) =>
          item.role === 'user' ? (
            <p key={item.id} className="ml-auto max-w-[85%] rounded-btn bg-surface-2 px-3 py-2 text-body text-ink">
              <span className="sr-only">Você: </span>
              {item.text}
            </p>
          ) : (
            <div key={item.id} className="flex max-w-[95%] flex-col gap-2">
              <p className="text-body text-ink">{item.text}</p>
              {item.proposal && <ProposalCard item={item} proposal={item.proposal} onConfirm={onConfirm} onCancel={onCancel} />}
            </div>
          ),
        )}
        {thinking !== null && (
          <>
            <p className="ml-auto max-w-[85%] rounded-btn bg-surface-2 px-3 py-2 text-body text-ink">{thinking}</p>
            <p className="text-body text-ink-soft" aria-busy="true">
              Pensando…
            </p>
          </>
        )}
      </div>
    </motion.section>
  )
}

function ProposalCard({
  item,
  proposal,
  onConfirm,
  onCancel,
}: {
  item: Extract<ThreadItem, { role: 'assistant' }>
  proposal: AssistantProposal
  onConfirm: (id: string) => void
  onCancel: (id: string) => void
}) {
  const settled = item.state === 'applied' || item.state === 'cancelled'
  return (
    <div className="flex flex-col gap-3 border-l-2 border-accent-ink pl-3" role="group" aria-label="Proposta do assistente">
      <ul className={`flex flex-col gap-1 text-body ${settled ? 'text-ink-soft' : 'text-ink'}`}>
        {proposal.summary.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      {item.state === 'applied' ? (
        <p className="text-body-strong text-accent-ink">
          Feito.{item.result && item.result.length > 0 && <span className="sr-only"> {item.result.join('. ')}</span>}
        </p>
      ) : item.state === 'cancelled' ? (
        <p className="text-caption text-ink-soft">Cancelado. Nada mudou.</p>
      ) : (
        <>
          {item.error && (
            <p role="alert" className="text-caption text-accent-ink">
              {item.error}
            </p>
          )}
          <div className="flex gap-2">
            <Button onClick={() => onConfirm(item.id)} disabled={item.state === 'applying'} aria-busy={item.state === 'applying' || undefined}>
              {item.state === 'applying' ? 'Aplicando…' : 'Confirmar'}
            </Button>
            <Button variant="quiet" onClick={() => onCancel(item.id)} disabled={item.state === 'applying'}>
              Cancelar
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
