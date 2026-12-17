import { Link } from 'react-router'
import { useCallback, useId, useState } from 'react'
import { monthName } from '@shared/dates.ts'
import { parseAmount } from '@shared/money.ts'
import type { CardMetrics, Metrics, MonthKey, PaymentMethod, Statement } from '@shared/types.ts'
import { usePayStatement, useUnpayStatement } from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { FeedbackToast, type Feedback } from '@/features/today/FeedbackToast.tsx'
import { formatBRL } from '@/lib/format.ts'

const brl = (c: number) => formatBRL(c, { hideZeroCents: true })
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const monthYear = (m: MonthKey) => `${monthName(m).slice(0, 3)}/${m.slice(0, 4)}`
/** paidAt é timestamp: dia em São Paulo. */
const paidDay = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }).format(new Date(iso))

function statusLabel(s: Statement) {
  if (s.status === 'paid') return null
  if (s.status === 'closed') return `fechada · vence ${ddmm(s.dueDate)}`
  return `aberta · fecha ${ddmm(s.closingDate)} · vence ${ddmm(s.dueDate)}`
}

/** Cartões (F8 item 5): fatura do mês, selo "Paga em", próximas faturas, quanto ainda deve. */
export function CardsPanel({ metrics, methods }: { metrics: Metrics; methods: PaymentMethod[] }) {
  const pay = usePayStatement()
  const unpay = useUnpayStatement()
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const closeFeedback = useCallback(() => setFeedback(null), [])
  const cards = metrics.cards.filter((c) => c.currentStatement || c.upcoming.length || c.remainingCents)
  if (cards.length === 0) return null

  function payNow(s: Statement, amountCents?: number) {
    pay.mutate(
      { paymentMethodId: s.paymentMethodId, month: s.month, amountCents },
      {
        onSuccess: (st) =>
          setFeedback({
            id: `${s.paymentMethodId}:${s.month}:${Date.now()}`,
            message:
              st.paidCents !== null && st.paidCents < s.totalCents
                ? `Pago ${brl(st.paidCents)}; ${brl(s.totalCents - st.paidCents)} foi para a próxima fatura`
                : `Fatura de ${monthName(s.month)} paga`,
            onUndo: () => unpay.mutate({ paymentMethodId: s.paymentMethodId, month: s.month }),
          }),
      },
    )
  }

  return (
    <section aria-labelledby="mes-cartoes" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id="mes-cartoes" className="text-title">
          Cartões
        </h2>
        <Link to="/importar" className="inline-flex min-h-11 items-center px-2 text-body-strong text-accent-ink">
          Importar fatura
        </Link>
      </div>
      <ul className="flex flex-col">
        {cards.map((c) => (
          <CardItem
            key={c.paymentMethodId}
            card={c}
            name={methods.find((m) => m.id === c.paymentMethodId)?.name ?? 'Cartão'}
            busy={pay.isPending && pay.variables?.paymentMethodId === c.paymentMethodId}
            onPay={payNow}
          />
        ))}
      </ul>
      <FeedbackToast feedback={feedback} onDone={closeFeedback} />
    </section>
  )
}

function CardItem({
  card,
  name,
  busy,
  onPay,
}: {
  card: CardMetrics
  name: string
  busy: boolean
  onPay: (s: Statement, amountCents?: number) => void
}) {
  const s = card.currentStatement
  const [other, setOther] = useState(false)
  const [amount, setAmount] = useState('')
  const inputId = useId()
  const cents = parseAmount(amount)
  const validOther = cents !== null && cents > 0 && !!s && cents <= s.totalCents

  return (
    <li className="border-b border-line py-3">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-body-strong">{name}</span>
        {s && <span className="text-body tabular-nums">{formatBRL(s.totalCents)}</span>}
      </div>
      {s && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-caption text-ink-soft">
            Fatura de {monthName(s.month)}
            {statusLabel(s) ? ` · ${statusLabel(s)}` : ''}
          </span>
          {s.status === 'paid' && (
            <span className="rounded-pill bg-surface-2 px-2.5 py-0.5 text-caption text-accent-ink">
              {s.paidAt ? `Paga em ${paidDay(s.paidAt)}` : 'Paga'}
              {s.paidCents !== null && s.paidCents < s.totalCents ? ` · ${brl(s.paidCents)}` : ''}
            </span>
          )}
        </div>
      )}

      {s && s.status !== 'paid' && (
        <div className="mt-3 flex flex-col gap-2">
          {!other ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="quiet" disabled={busy} onClick={() => onPay(s)}>
                {busy ? 'Pagando…' : `Pagar ${brl(s.totalCents)}`}
              </Button>
              <Button variant="plain" onClick={() => setOther(true)}>
                Pagar outro valor
              </Button>
            </div>
          ) : (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!validOther) return
                onPay(s, cents!)
                setOther(false)
                setAmount('')
              }}
            >
              <div className="flex min-w-32 flex-1 flex-col gap-1">
                <label htmlFor={inputId} className="text-caption text-ink-soft">
                  Quanto pagou (R$)
                </label>
                <input
                  id={inputId}
                  inputMode="decimal"
                  autoFocus
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="min-h-11 rounded-btn bg-surface-2 px-3 text-body text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-accent-ink"
                />
              </div>
              <Button type="submit" variant="quiet" disabled={!validOther || busy}>
                Pagar
              </Button>
              <Button variant="plain" onClick={() => setOther(false)}>
                Cancelar
              </Button>
              {cents !== null && s && cents < s.totalCents && cents > 0 && (
                <p className="w-full text-caption text-ink-soft">O resto, {brl(s.totalCents - cents)}, vai para a próxima fatura.</p>
              )}
            </form>
          )}
        </div>
      )}

      {card.upcoming.length > 0 && (
        <p className="mt-3 text-caption text-ink-soft">
          Próximas:{' '}
          {card.upcoming.slice(0, 4).map((u, i) => (
            <span key={u.month}>
              {i ? ' · ' : ''}
              {monthName(u.month).slice(0, 3)} <span className="text-ink tabular-nums">{brl(u.totalCents)}</span>
            </span>
          ))}
          {card.upcoming.length > 4 ? ' …' : ''}
        </p>
      )}
      {card.remainingCents > 0 && (
        <p className="mt-1 text-body">
          Ainda deve <span className="tabular-nums">{brl(card.remainingCents)}</span>
          {card.endsMonth ? `, termina em ${monthYear(card.endsMonth)}` : ''}
        </p>
      )}
    </li>
  )
}
