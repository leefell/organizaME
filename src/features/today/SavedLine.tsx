import { Link } from 'react-router'
import { useSavings } from '@/api/queries.ts'
import { formatBRL } from '@/lib/format.ts'

/** Linha discreta em Hoje: total das caixinhas, leva à aba. Some se não houver caixinha. */
export function SavedLine() {
  const savings = useSavings()
  const data = savings.data
  if (!data || data.boxes.every((b) => b.archivedAt)) return null
  return (
    <Link to="/caixinhas" className="mt-1 inline-flex min-h-11 items-center text-body text-ink-soft">
      Guardado: <span className="ml-1 text-ink tabular-nums">{formatBRL(data.totalCents, { hideZeroCents: true })}</span>
      <span aria-hidden="true" className="ml-1">
        →
      </span>
    </Link>
  )
}
