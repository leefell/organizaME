import { AnimatePresence } from 'motion/react'
import { weekdayOf } from '@shared/dates.ts'
import type { Category, MonthView, Transaction } from '@shared/types.ts'
import { NumberDisplay } from '@/components/NumberDisplay.tsx'
import { TransactionRow } from '@/components/TransactionRow.tsx'
import { dateLabel } from '@/features/composer/labels.ts'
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
