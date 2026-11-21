import { motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { parseEntry } from '@shared/parser/index.ts'
import type { EntryOverrides, ParsedEntry } from '@shared/types.ts'
import { useParserContext } from '@/api/queries.ts'
import { useToday } from '@/lib/clock.ts'
import { TAP_SCALE, useSpring } from '@/motion/springs.ts'
import { readDraft, writeDraft } from './draft.ts'
import { EntrySheet } from './EntrySheet.tsx'
import { effectiveEntry, type EntryExtras } from './entry.ts'
import { PreviewChips, type SheetField } from './PreviewChips.tsx'

export interface SendInput {
  text: string
  clientId: string
  overrides: EntryOverrides
  parsed: ParsedEntry | undefined
  extras: EntryExtras
}

/** Resultado do envio: 'ok' apaga o rascunho; os outros devolvem o texto ao campo. */
export type SendOutcome = 'ok' | 'missing_amount' | 'no_credit_card' | 'amount_too_large' | 'installment_too_small' | 'offline' | 'error'

const newClientId = () => crypto.randomUUID()

const ERRORS: Record<Exclude<SendOutcome, 'ok'>, string> = {
  missing_amount: 'Faltou o valor. Ex.: 32 almoço',
  no_credit_card: 'Para parcelar, cadastre um cartão de crédito em Ajustes.',
  amount_too_large: 'Valor grande demais. Confira os zeros.',
  installment_too_small: 'Cada parcela precisa de pelo menos 1 centavo. Diminua o número de vezes.',
  offline: 'Sem conexão. O texto ficou guardado; tente de novo.',
  error: 'Não deu para lançar agora. O texto ficou guardado; tente de novo.',
}

/**
 * Campo de lançamento fixo embaixo, como a caixa de mensagem de um chat.
 * Lê o texto a cada tecla, mostra a prévia em fichas e salva num passo só.
 * `onSend` é chamado de forma síncrona no mesmo evento que limpa o campo,
 * para a ficha de valor poder "voar" até a linha nova da lista.
 */
export function Composer({ onSend }: { onSend: (input: SendInput) => Promise<SendOutcome> }) {
  const ctx = useParserContext()
  const today = useToday()
  const [text, setText] = useState(readDraft)
  const [overrides, setOverrides] = useState<EntryOverrides>({})
  const [extras, setExtras] = useState<EntryExtras>({})
  const [clientId, setClientId] = useState<string>(newClientId)
  const [error, setError] = useState<Exclude<SendOutcome, 'ok'> | null>(null)
  const [sheet, setSheet] = useState<SheetField | null>(null)
  const textRef = useRef(text)
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const sendSpring = useSpring('bouncy')

  useEffect(() => {
    textRef.current = text
  }, [text])

  // Atalho "/" no desktop leva ao campo.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
      e.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const parsed = useMemo(
    () => (text.trim() && ctx.data ? parseEntry(text, ctx.data) : undefined),
    [text, ctx.data],
  )
  const entry = parsed ? effectiveEntry(parsed, overrides) : null
  const missingAmount = !!text.trim() && !!parsed && entry?.amountCents === null
  const canSend = !!text.trim() && !missingAmount
  const hint = missingAmount ? ERRORS.missing_amount : error ? ERRORS[error] : null

  function change(value: string) {
    setText(value)
    writeDraft(value)
    setError(null)
    if (!value.trim()) {
      setOverrides({})
      setExtras({})
    }
  }

  async function send() {
    if (!canSend) return
    const sent: SendInput = { text: text.trim(), clientId, overrides, parsed, extras }
    // Limpa o campo e entrega o lançamento no mesmo evento (a ficha voa para a lista).
    setText('')
    setOverrides({})
    setExtras({})
    setClientId(newClientId())
    setSheet(null)
    setError(null)
    const outcome = await onSend(sent)
    if (outcome === 'ok') {
      // Só apaga o rascunho se nada novo foi digitado enquanto salvava.
      writeDraft(textRef.current)
      return
    }
    // Falhou: o texto volta ao campo, com o mesmo clientId (reenviar não duplica).
    if (!textRef.current) {
      setText(sent.text)
      setOverrides(sent.overrides)
      setExtras(sent.extras)
      setClientId(sent.clientId)
    }
    setError(outcome)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send()
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30">
      <div className="pointer-events-auto mx-auto w-full max-w-xl bg-gradient-to-t from-bg from-70% to-transparent px-gutter pt-6 pb-[max(env(safe-area-inset-bottom),12px)]">
        {entry && ctx.data && (
          <PreviewChips
            entry={entry}
            clientId={clientId}
            today={today}
            categories={ctx.data.categories}
            methods={ctx.data.paymentMethods}
            onEdit={setSheet}
            onPickCategory={(id) => setOverrides((o) => ({ ...o, categoryId: id }))}
          />
        )}
        <p id={hintId} aria-live="polite" className="min-h-0 px-1 text-caption text-accent-ink empty:hidden">
          {hint}
        </p>
        <form onSubmit={onSubmit} className="mt-2 flex items-center gap-2 rounded-pill bg-surface p-1.5 pl-5 shadow-float">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => change(e.target.value)}
            placeholder="Ex.: 32 almoço"
            aria-label="Lançamento"
            aria-describedby={hint ? hintId : undefined}
            aria-invalid={missingAmount || undefined}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-soft"
          />
          <motion.button
            type="submit"
            aria-label="Lançar"
            disabled={!canSend}
            whileTap={canSend ? { scale: TAP_SCALE } : undefined}
            transition={sendSpring}
            className="grid size-11 shrink-0 place-items-center rounded-pill bg-accent text-on-accent disabled:opacity-40"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M10 16V4M10 4L4.5 9.5M10 4l5.5 5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.button>
        </form>
      </div>
      {entry && ctx.data && (
        <EntrySheet
          open={sheet !== null}
          focus={sheet}
          entry={entry}
          extras={extras}
          categories={ctx.data.categories}
          methods={ctx.data.paymentMethods}
          onOverride={(o) => setOverrides((cur) => ({ ...cur, ...o }))}
          onExtras={setExtras}
          onClose={() => setSheet(null)}
          onSubmit={() => void send()}
        />
      )}
    </div>
  )
}
