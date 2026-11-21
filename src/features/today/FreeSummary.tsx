import { useState } from 'react'
import { daysInMonth, monthName, parseISODate } from '@shared/dates.ts'
import type { MonthTotals, MonthView, PaymentMethod, Statement } from '@shared/types.ts'
import { FreeExplanation } from '@/components/FreeExplanation.tsx'
import { formatBRL } from '@/lib/format.ts'

/** "R$ 3.040" grande com os centavos menores: o número que o dono olha todo dia. */
function Figure({ cents }: { cents: number }) {
  const abs = Math.abs(cents)
  const reais = formatBRL(abs - (abs % 100), { hideZeroCents: true })
  const rest = abs % 100
  return (
    <span className="tabular-nums">
      <span aria-hidden="true">
        <span className="text-figure lg:text-figure-lg">
          {cents < 0 ? '−' : ''}
          {reais}
        </span>
        {rest > 0 && <span className="text-title">,{String(rest).padStart(2, '0')}</span>}
      </span>
      <span className="sr-only">{`${cents < 0 ? 'menos ' : ''}${formatBRL(abs)}`}</span>
    </span>
  )
}

export function FreeSummary({
  view,
  openStatements,
  methods,
}: {
  view: MonthView
  openStatements: Statement[]
  methods: PaymentMethod[]
}) {
  const [open, setOpen] = useState(false)
  const totals: MonthTotals = view.totals
  const { year, month } = parseISODate(`${view.month}-01`)
  const lastDay = daysInMonth(year, month)
  const name = monthName(view.month)

  return (
    <section aria-labelledby="livres-titulo">
      <h1 id="livres-titulo" className="text-title text-ink-soft">
        {name}
      </h1>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-mx-1 mt-1 rounded-btn px-1 text-left"
        aria-label={`${totals.freeCents < 0 ? 'menos ' : ''}${formatBRL(Math.abs(totals.freeCents))} ${totals.freeCents < 0 ? 'acima do que entrou' : `livres até dia ${lastDay}`}. Ver o cálculo`}
      >
        <Figure cents={totals.freeCents} />
        <span className="block text-body text-ink-soft">
          {totals.freeCents < 0 ? 'acima do que entrou no mês' : `livres até dia ${lastDay}`}
        </span>
      </button>
      {openStatements.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1">
          {openStatements.map((s) => (
            <li key={`${s.paymentMethodId}-${s.month}`} className="text-body text-ink-soft">
              Fatura de {monthName(s.month)}
              {methods.length > 1 && methods.filter((m) => m.kind === 'credit').length > 1
                ? ` (${methods.find((m) => m.id === s.paymentMethodId)?.name ?? ''})`
                : ''}
              : <span className="text-ink tabular-nums">{formatBRL(s.totalCents, { hideZeroCents: true })}</span>
            </li>
          ))}
        </ul>
      )}

      <FreeExplanation view={view} open={open} onClose={() => setOpen(false)} />
    </section>
  )
}
