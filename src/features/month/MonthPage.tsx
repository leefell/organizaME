import { Link, Navigate, useParams } from 'react-router'
import { currentMonth, isMonthKey, monthName, shiftMonth } from '@/lib/format.ts'

/** Mês (spec 5.4). Esqueleto da F1: navegação entre meses; o conteúdo chega na F5. */
export function MonthPage() {
  const { month } = useParams()
  if (!isMonthKey(month)) return <Navigate to={`/mes/${currentMonth()}`} replace />

  const year = Number(currentMonth().slice(0, 4))
  const prev = shiftMonth(month, -1)
  const next = shiftMonth(month, 1)

  return (
    <section aria-labelledby="mes-titulo" className="flex flex-1 flex-col px-gutter pt-6 lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          to={`/mes/${prev}`}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-btn text-title text-ink-soft"
          aria-label={`Mês anterior: ${monthName(prev, year)}`}
        >
          ←
        </Link>
        <h1 id="mes-titulo" className="text-heading">
          {monthName(month, year)}
        </h1>
        <Link
          to={`/mes/${next}`}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-btn text-title text-ink-soft"
          aria-label={`Próximo mês: ${monthName(next, year)}`}
        >
          →
        </Link>
      </div>
    </section>
  )
}
