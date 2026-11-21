import { motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { needsAssistant, parseEntry } from '@shared/parser/index.ts'
import { words } from '@shared/parser/normalize.ts'
import type { EntryOverrides, ParsedEntry } from '@shared/types.ts'
import { isApiError } from '@/api/client.ts'
import { useApplyProposal, useAskAssistant, useParserContext } from '@/api/queries.ts'
import { useToday } from '@/lib/clock.ts'
import { useMediaQuery } from '@/lib/useMediaQuery.ts'
import { TAP_SCALE, useSpring } from '@/motion/springs.ts'
import { AssistantThread, type ThreadItem } from './AssistantThread.tsx'
import { readDraft, writeDraft } from './draft.ts'
import { EntrySheet } from './EntrySheet.tsx'
import { effectiveEntry, type EntryExtras } from './entry.ts'
import { Chip } from '@/components/Chip.tsx'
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

/** Trocas mandadas ao assistente como contexto (o servidor aceita até 6). */
const HISTORY_LIMIT = 6

/** Sugestões do campo vazio: as perguntas já vão; o ajuste só preenche o começo. */
const SUGGESTIONS = [
  { label: 'Quanto gastei esse mês?', text: 'Quanto gastei esse mês?', send: true },
  { label: 'O que vence essa semana?', text: 'O que vence essa semana?', send: true },
  { label: 'Ajustar uma fatura', text: 'ajusta a fatura do ', send: false },
] as const

const APPLY_ERRORS: Record<number, string> = {
  410: 'Essa proposta venceu (vale 10 minutos). Peça de novo.',
  409: 'Essa proposta já foi aplicada.',
  404: 'Essa proposta não existe mais. Peça de novo.',
}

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
  const ask = useAskAssistant()
  const applyProposal = useApplyProposal()
  const [thread, setThread] = useState<ThreadItem[]>([])
  const [thinking, setThinking] = useState<string | null>(null)
  /** O servidor disse `unavailable`: o resto da sessão vai direto pelo leitor simples. */
  const [assistantOff, setAssistantOff] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const roomy = useMediaQuery('(min-width: 400px)')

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
  const toAssistant = !assistantOff && !!parsed && needsAssistant(text, parsed)
  // Sem valor só segue se parecer um pedido ao assistente (pergunta, comando ou frase de 3+ palavras):
  // "almoço" sozinho continua bloqueado com a dica do que falta.
  const looksLikeRequest =
    !!parsed && (needsAssistant(text, { ...parsed, amountCents: 1, confidence: 'high' }) || words(text).length >= 3)
  const blocked = missingAmount && (assistantOff || !looksLikeRequest)
  const busy = thinking !== null
  /** Vai mesmo para o assistente (texto bloqueado por falta de valor não conta). */
  const assistantRoute = toAssistant && !blocked
  const canSend = !!text.trim() && !blocked && !busy
  const hint = blocked ? ERRORS.missing_amount : error ? ERRORS[error] : (notice ?? (assistantRoute && !busy ? 'Vai para o assistente' : null))

  function change(value: string) {
    setText(value)
    writeDraft(value)
    setError(null)
    setNotice(null)
    if (!value.trim()) {
      setOverrides({})
      setExtras({})
    }
  }

  /** Devolve o texto ao campo (com o mesmo clientId) quando o envio falha. */
  function restore(sent: SendInput, outcome: Exclude<SendOutcome, 'ok'>) {
    if (!textRef.current) {
      setText(sent.text)
      setOverrides(sent.overrides)
      setExtras(sent.extras)
      setClientId(sent.clientId)
    }
    setError(outcome)
  }

  /** Leitor simples: salva num passo só. */
  async function sendSimple(sent: SendInput) {
    const outcome = await onSend(sent)
    if (outcome === 'ok') {
      // Só apaga o rascunho se nada novo foi digitado enquanto salvava.
      writeDraft(textRef.current)
      return
    }
    restore(sent, outcome)
  }

  /** Assistente: pergunta ou pedido. Nada é escrito sem "Confirmar". */
  async function sendToAssistant(sent: SendInput) {
    const history = thread
      .slice(-HISTORY_LIMIT)
      .map((m) => ({ role: m.role, text: m.text }))
    setThinking(sent.text)
    try {
      const res = await ask.mutateAsync({ message: sent.text, ...(history.length ? { history } : {}) })
      if ('unavailable' in res) {
        setAssistantOff(true)
        setNotice('Assistente desligado')
        if (sent.parsed?.amountCents == null && sent.overrides.amountCents === undefined) {
          restore(sent, 'missing_amount')
          return
        }
        await sendSimple(sent)
        return
      }
      setThread((t) => [
        ...t,
        { id: `u-${crypto.randomUUID()}`, role: 'user', text: sent.text },
        { id: `a-${crypto.randomUUID()}`, role: 'assistant', text: res.reply, proposal: res.proposal, state: 'open' },
      ])
      writeDraft(textRef.current)
    } catch (e) {
      if (isApiError(e, 503) && e.code === 'assistant_busy') {
        // Ocupado: a frase do servidor vai na bolha e o texto volta ao campo para tentar de novo.
        const reply = (e.details as { reply?: unknown } | undefined)?.reply
        setThread((t) => [
          ...t,
          { id: `u-${crypto.randomUUID()}`, role: 'user', text: sent.text },
          {
            id: `a-${crypto.randomUUID()}`,
            role: 'assistant',
            text: typeof reply === 'string' ? reply : 'O assistente está ocupado agora. Tente de novo em instantes.',
            proposal: null,
            state: 'open',
          },
        ])
        restore(sent, 'error')
        setError(null)
        return
      }
      if (isApiError(e, 429)) {
        restore(sent, 'error')
        setError(null)
        setNotice('Muitas mensagens ao assistente nesta hora. Tente mais tarde.')
        return
      }
      restore(sent, isApiError(e, 0) ? 'offline' : 'error')
    } finally {
      setThinking(null)
    }
  }

  function setItem(id: string, patch: Partial<Extract<ThreadItem, { role: 'assistant' }>>) {
    setThread((t) => t.map((m) => (m.id === id && m.role === 'assistant' ? { ...m, ...patch } : m)))
  }

  function confirm(id: string) {
    const item = thread.find((m) => m.id === id)
    if (!item || item.role !== 'assistant' || !item.proposal) return
    setItem(id, { state: 'applying', error: undefined })
    applyProposal.mutate(item.proposal.id, {
      onSuccess: (r) => setItem(id, { state: 'applied', result: r.summary }),
      onError: (e) => {
        const status = isApiError(e) ? e.status : 0
        const settled = status === 409
        setItem(id, {
          state: settled ? 'applied' : 'failed',
          error: APPLY_ERRORS[status] ?? 'Não deu para aplicar. Nada foi alterado; tente de novo.',
        })
      },
    })
  }

  async function send(direct?: string) {
    let sent: SendInput
    let viaAssistant: boolean
    if (direct !== undefined) {
      // Sugestão tocada: manda a frase pronta, sem passar pelo campo.
      if (busy || !ctx.data) return
      const p = parseEntry(direct, ctx.data)
      sent = { text: direct, clientId, overrides: {}, parsed: p, extras: {} }
      viaAssistant = !assistantOff && needsAssistant(direct, p)
    } else {
      if (!canSend) return
      sent = { text: text.trim(), clientId, overrides, parsed, extras }
      viaAssistant = toAssistant
    }
    // Limpa o campo e entrega o lançamento no mesmo evento (a ficha voa para a lista).
    setText('')
    setOverrides({})
    setExtras({})
    setClientId(newClientId())
    setSheet(null)
    setError(null)
    setNotice(null)
    if (viaAssistant) await sendToAssistant(sent)
    else await sendSimple(sent)
  }

  const showSuggestions = focused && !text && !busy && !assistantOff && thread.length === 0 && !!ctx.data

  function pickSuggestion(sug: (typeof SUGGESTIONS)[number]) {
    if (sug.send) {
      void send(sug.text)
      return
    }
    change(sug.text)
    const el = inputRef.current
    el?.focus()
    requestAnimationFrame(() => el?.setSelectionRange(sug.text.length, sug.text.length))
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send()
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30">
      <div className="pointer-events-auto mx-auto w-full max-w-xl bg-gradient-to-t from-bg from-70% to-transparent px-gutter pt-6 pb-[max(env(safe-area-inset-bottom),12px)]">
        {(thread.length > 0 || busy) && (
          <AssistantThread
            items={thread}
            thinking={thinking}
            onConfirm={confirm}
            onCancel={(id) => setItem(id, { state: 'cancelled', error: undefined })}
            onClose={() => setThread([])}
          />
        )}
        {showSuggestions && (
          <div className="-mx-gutter overflow-x-auto px-gutter [scrollbar-width:none]">
            <div
              role="group"
              aria-label="Sugestões para o assistente"
              // Não tira o foco do campo ao tocar (senão as sugestões somem antes do clique).
              onMouseDown={(e) => e.preventDefault()}
              className="flex w-max gap-2 py-1"
            >
              {SUGGESTIONS.map((sug) => (
                <Chip key={sug.label} onClick={() => pickSuggestion(sug)} className="font-medium">
                  {sug.label}
                </Chip>
              ))}
            </div>
          </div>
        )}
        {entry && ctx.data && !toAssistant && (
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
        <p id={hintId} aria-live="polite" className={`min-h-0 px-1 text-caption empty:hidden ${blocked || error ? 'text-accent-ink' : 'text-ink-soft'}`}>
          {hint}
        </p>
        <form
          onSubmit={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node | null)) setFocused(false)
          }}
          className="mt-2 flex items-center gap-2 rounded-pill bg-surface p-1.5 pl-5 shadow-float">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => change(e.target.value)}
            placeholder={roomy ? 'Ex.: 32 almoço · ou pergunte: quanto gastei esse mês?' : 'Ex.: 32 almoço · ou pergunte algo'}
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
            aria-label={assistantRoute ? 'Enviar ao assistente' : 'Lançar'}
            disabled={!canSend}
            whileTap={canSend ? { scale: TAP_SCALE } : undefined}
            transition={sendSpring}
            className="grid size-11 shrink-0 place-items-center rounded-pill bg-accent text-on-accent disabled:opacity-40"
          >
            {assistantRoute ? (
              // Faísca: a frase vai para o assistente.
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M9 2.5c.5 3.6 1.9 5 5.5 5.5-3.6.5-5 1.9-5.5 5.5-.5-3.6-1.9-5-5.5-5.5 3.6-.5 5-1.9 5.5-5.5Z" fill="currentColor" />
                <path d="M15 12.5c.25 1.6.9 2.25 2.5 2.5-1.6.25-2.25.9-2.5 2.5-.25-1.6-.9-2.25-2.5-2.5 1.6-.25 2.25-.9 2.5-2.5Z" fill="currentColor" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M10 16V4M10 4L4.5 9.5M10 4l5.5 5.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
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
