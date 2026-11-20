import { useCallback, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { monthName, weekdayOf } from '@shared/dates.ts'
import type { Category, MonthView, PaymentMethod, Statement, Transaction } from '@shared/types.ts'
import { usePayStatement, useUndoPayStatement } from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { NumberDisplay } from '@/components/NumberDisplay.tsx'
import { TransactionRow } from '@/components/TransactionRow.tsx'
import { dateLabel } from '@/features/composer/labels.ts'
import { FeedbackToast, type Feedback } from '@/features/today/FeedbackToast.tsx'
import { formatBRL } from '@/lib/format.ts'

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const brl = (c: number) => formatBRL(c, { hideZeroCents: true })

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-title">
      {children}
    </h2>
  )
}

export function DayList({
  view,
  today,
  categories,
  onSelect,
}: {
  view: MonthView
  today: string
  categories: Category[]
  onSelect: (t: Transaction) => void
}) {
  const byDay = new Map<string, Transaction[]>()
  for (const t of [...view.transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))) {
    byDay.set(t.date, [...(byDay.get(t.date) ?? []), t])
  }
  if (byDay.size === 0) {
    return <p className="mt-6 text-body text-ink-soft">Nenhum lançamento neste mês ainda.</p>
  }
  return (
    <div className="flex flex-col gap-6">
      {[...byDay.entries()].map(([date, txs]) => {
        const rel = dateLabel(date, today)
        const label = /^\d/.test(rel) ? `${WEEKDAYS[weekdayOf(date)]}, ${ddmm(date)}` : `${rel}, ${ddmm(date)}`
        const dayTotal = txs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountCents, 0)
        return (
          <section key={date} aria-label={label}>
            <h3 className="flex items-baseline justify-between text-caption text-ink-soft">
              <span>{label}</span>
              {dayTotal > 0 && <span className="tabular-nums">−{brl(dayTotal)}</span>}
            </h3>
            <ul>
              <AnimatePresence initial={false}>
                {txs.map((t) => (
                  <TransactionRow key={t.id} t={t} categories={categories} onSelect={onSelect} />
                ))}
              </AnimatePresence>
            </ul>
          </section>
        )
      })}
    </div>
  )
}

export function CategoryBudgets({ view, categories }: { view: MonthView; categories: Category[] }) {
  const rows = view.totals.byCategory
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="mes-categorias">
      <SectionTitle id="mes-categorias">Categorias</SectionTitle>
      <ul className="mt-3">
        {rows.map((r) => {
          const name = categories.find((c) => c.id === r.categoryId)?.name ?? 'Sem categoria'
          const ratio = r.budgetCents ? r.spentCents / r.budgetCents : null
          const over = r.budgetCents !== null && r.spentCents > r.budgetCents
          return (
            <li key={r.categoryId ?? 'none'} className="border-b border-line py-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-body">{name}</span>
                <span className="text-body tabular-nums">
                  {brl(r.spentCents)}
                  {r.budgetCents !== null && <span className="text-ink-soft"> de {brl(r.budgetCents)}</span>}
                </span>
              </div>
              {ratio !== null && (
                <>
                  <div
                    className="mt-2 h-1 overflow-hidden rounded-pill bg-line"
                    role="meter"
                    aria-label={`Meta de ${name}`}
                    aria-valuemin={0}
                    aria-valuemax={r.budgetCents!}
                    aria-valuenow={r.spentCents}
                  >
                    <div className="h-full rounded-pill bg-accent" style={{ width: `${Math.min(1, ratio) * 100}%` }} />
                  </div>
                  {over && <p className="mt-1 text-caption text-accent-ink">passou {brl(r.spentCents - r.budgetCents!)} da meta</p>}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function statusLabel(s: Statement) {
  if (s.status === 'paid') return 'paga'
  if (s.status === 'closed') return `fechada · vence ${ddmm(s.dueDate)}`
  return `aberta · fecha ${ddmm(s.closingDate)} · vence ${ddmm(s.dueDate)}`
}

export function Statements({ view, methods }: { view: MonthView; methods: PaymentMethod[] }) {
  const pay = usePayStatement()
  const undo = useUndoPayStatement()
  // Pagar não pede confirmação: o Desfazer fica 5 s, como no lançamento.
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const closeFeedback = useCallback(() => setFeedback(null), [])
  if (view.statements.length === 0) return null

  function payNow(s: Statement) {
    pay.mutate(
      { paymentMethodId: s.paymentMethodId, month: s.month },
      {
        onSuccess: ({ pendingIds }) =>
          setFeedback({
            id: `${s.paymentMethodId}:${s.month}:${Date.now()}`,
            message: `Fatura de ${monthName(s.month)} paga`,
            onUndo: () => undo.mutate(pendingIds),
          }),
      },
    )
  }

  return (
    <section aria-labelledby="mes-faturas">
      <SectionTitle id="mes-faturas">Faturas</SectionTitle>
      <ul className="mt-3">
        {view.statements.map((s) => {
          const card = methods.find((m) => m.id === s.paymentMethodId)?.name ?? 'Cartão'
          const busy = pay.isPending && pay.variables?.paymentMethodId === s.paymentMethodId
          return (
            <li key={s.paymentMethodId} className="border-b border-line py-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-body">
                  Fatura de {monthName(s.month)} · {card}
                </span>
                <NumberDisplay cents={s.totalCents} />
              </div>
              <div className="mt-1 flex items-center justify-between gap-4">
                <span className="text-caption text-ink-soft">{statusLabel(s)}</span>
                {s.status !== 'paid' && (
                  <Button variant="quiet" disabled={busy} onClick={() => payNow(s)}>
                    {busy ? 'Pagando…' : 'Pagar fatura'}
                  </Button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <FeedbackToast feedback={feedback} onDone={closeFeedback} />
    </section>
  )
}

export function FixedAndInstallments({ view }: { view: MonthView }) {
  const recurring = view.transactions.filter((t) => t.recurrenceId).sort((a, b) => a.date.localeCompare(b.date))
  const parcels = view.transactions.filter((t) => t.installmentPlanId).sort((a, b) => a.date.localeCompare(b.date))
  if (recurring.length + parcels.length === 0) return null
  const item = (t: Transaction, extra: string) => (
    <li key={t.id} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
      <span className="min-w-0">
        <span className="block truncate text-body">{t.title}</span>
        <span className="block text-caption text-ink-soft">
          {extra}
          {t.projected ? ' · previsto' : t.status === 'pending' ? ' · pendente' : ' · pago'}
        </span>
      </span>
      <NumberDisplay cents={t.amountCents} kind={t.kind} soft={t.status === 'pending' || !!t.projected} />
    </li>
  )
  return (
    <section aria-labelledby="mes-fixas">
      <SectionTitle id="mes-fixas">Contas fixas e parcelas</SectionTitle>
      <ul className="mt-3">
        {recurring.map((t) => item(t, `todo dia ${Number(t.date.slice(8, 10))}`))}
        {parcels.map((t) => item(t, `parcela ${t.installmentNumber} de ${t.installmentCount}`))}
      </ul>
    </section>
  )
}
