import { useState } from 'react'
import type { SavingsOverview } from '@shared/types.ts'
import { formatBRL } from '@/lib/format.ts'

const brl = (c: number) => formatBRL(c, { hideZeroCents: true })
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

/**
 * Total guardado no tempo (dataviz): uma série só, então sem legenda (o
 * título nomeia). Linha de 2 px em --chart-in, degraus entre atualizações
 * (o saldo vale até a próxima), ponto final >= 8 px, hover com valor e tabela
 * para leitor de tela. Nada anima sozinho.
 */
export function SavingsChart({ history }: { history: SavingsOverview['history'] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (history.length < 2) return null
  const W = 300
  const H = 100
  const max = Math.max(1, ...history.map((h) => h.totalCents))
  const t0 = Date.parse(history[0]!.date)
  const span = Math.max(1, Date.parse(history.at(-1)!.date) - t0)
  const x = (d: string) => ((Date.parse(d) - t0) / span) * W
  const y = (c: number) => H - (c / max) * (H - 8) - 2
  // Degraus: o saldo fica igual até a próxima atualização.
  const d = history
    .map((h, i) => (i === 0 ? `M${x(h.date)},${y(h.totalCents)}` : `H${x(h.date)}V${y(h.totalCents)}`))
    .join('')
  const last = history.at(-1)!
  const h = hover !== null ? history[hover] : null

  return (
    <div className="flex flex-col gap-2">
      <div
        className="relative"
        aria-hidden="true"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          let best = 0
          history.forEach((p, i) => {
            if (Math.abs(x(p.date) - px) < Math.abs(x(history[best]!.date) - px)) best = i
          })
          setHover(best)
        }}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-28 w-full overflow-visible">
          <line x1="0" x2={W} y1={H - 1} y2={H - 1} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
          <path d={d} fill="none" stroke="var(--chart-in)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {h && <line x1={x(h.date)} x2={x(h.date)} y1="0" y2={H} stroke="var(--ink-soft)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        <span
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-chart-in ring-2 ring-bg"
          style={{ left: `${(x(last.date) / W) * 100}%`, top: `${(y(last.totalCents) / H) * 100}%` }}
        />
        {h && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-btn bg-surface px-3 py-2 text-caption whitespace-nowrap shadow-float"
            style={{ left: `${Math.min(85, Math.max(15, (x(h.date) / W) * 100))}%` }}
          >
            <div className="text-ink-soft">{ddmm(h.date)}</div>
            <div className="text-ink">{brl(h.totalCents)}</div>
          </div>
        )}
      </div>
      <div className="flex justify-between text-caption text-ink-soft" aria-hidden="true">
        <span>{ddmm(history[0]!.date)}</span>
        <span>{ddmm(last.date)}</span>
      </div>
      <table className="sr-only">
        <caption>Total guardado por data de atualização</caption>
        <tbody>
          {history.map((p) => (
            <tr key={p.date}>
              <td>{ddmm(p.date)}</td>
              <td>{formatBRL(p.totalCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
