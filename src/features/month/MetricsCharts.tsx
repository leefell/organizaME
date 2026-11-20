import { useId, useState, type ReactNode } from 'react'
import { monthName, weekdayOf } from '@shared/dates.ts'
import type { Category, ISODate, Metrics, MonthKey } from '@shared/types.ts'
import { formatBRL } from '@/lib/format.ts'

/*
 * Gráficos do mês (F8). Regras da skill dataviz: marcas finas (linhas de 2 px,
 * barras com ponta arredondada de 4 px na base), grade e eixos recessivos,
 * legenda sempre que houver 2 séries, rótulos diretos seletivos, hover/foco
 * com valor, tabela para leitor de tela. Cores: --chart-in / --chart-out
 * (par validado por tema) e tinta suave para a referência. Nada anima sozinho.
 */

const brl = (c: number) => formatBRL(c, { hideZeroCents: true })
const short = (m: MonthKey) => monthName(m).slice(0, 3)
/** Rótulo curto para colunas estreitas: 4,3 mil · 240 · −1,2 mil (o valor exato fica no hover e na tabela). */
const compact = (c: number) => {
  const sign = c < 0 ? '−' : ''
  const reais = Math.abs(c) / 100
  if (reais >= 1000) return `${sign}${(reais / 1000).toFixed(1).replace('.', ',').replace(',0', '')} mil`
  return `${sign}${Math.round(reais)}`
}

function ChartCard({ title, summary, children, table }: { title: string; summary: string; children: ReactNode; table: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 id={id} className="text-title">
          {title}
        </h2>
        <p className="text-caption text-ink-soft">{summary}</p>
      </div>
      <div aria-hidden="true">{children}</div>
      <table className="sr-only">{table}</table>
    </section>
  )
}

function Legend({ items }: { items: { label: string; swatch?: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-4 text-caption text-ink-soft">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          {i.swatch}
          {i.label}
        </span>
      ))}
    </div>
  )
}

// 1. Ritmo do mês ---------------------------------------------------------

export function PaceChart({ metrics, today, month }: { metrics: Metrics; today: ISODate; month: MonthKey }) {
  const [hover, setHover] = useState<number | null>(null)
  const pace = metrics.pace
  const isCurrent = today.slice(0, 7) === month
  const lastDay = isCurrent ? Number(today.slice(8, 10)) : pace.length
  const current = pace.slice(0, lastDay)
  const max = Math.max(1, ...pace.map((p) => Math.max(p.previousCents ?? 0, p.day <= lastDay ? p.currentCents : 0)))
  const W = 300
  const H = 120
  const x = (day: number) => ((day - 1) / Math.max(1, pace.length - 1)) * W
  const y = (c: number) => H - (c / max) * (H - 6) - 2
  const path = (pts: { day: number; v: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.v).toFixed(1)}`).join('')
  const hasPrev = pace.some((p) => p.previousCents !== null)
  const now = current[current.length - 1]
  const prevSameDay = now ? pace[now.day - 1]?.previousCents ?? null : null
  const diff = now && prevSameDay !== null ? now.currentCents - prevSameDay : null
  const summary = now
    ? `${brl(now.currentCents)} gastos até o dia ${now.day}${diff === null ? '' : diff > 0 ? `, ${brl(diff)} a mais que no mesmo dia do mês passado` : diff < 0 ? `, ${brl(-diff)} a menos que no mesmo dia do mês passado` : ', igual ao mês passado'}`
    : 'Sem gastos ainda.'
  const h = hover !== null ? pace[hover - 1] : null

  return (
    <ChartCard
      title="Ritmo do mês"
      summary={summary}
      table={
        <>
          <caption>Gasto acumulado por dia</caption>
          <thead>
            <tr>
              <th>Dia</th>
              <th>Este mês</th>
              <th>Mês passado</th>
            </tr>
          </thead>
          <tbody>
            {pace.map((p) => (
              <tr key={p.day}>
                <td>{p.day}</td>
                <td>{p.day <= lastDay ? formatBRL(p.currentCents) : ''}</td>
                <td>{p.previousCents === null ? '' : formatBRL(p.previousCents)}</td>
              </tr>
            ))}
          </tbody>
        </>
      }
    >
      <Legend
        items={[
          { label: 'Este mês', swatch: <span className="h-0.5 w-4 rounded-pill bg-chart-out" /> },
          ...(hasPrev ? [{ label: 'Mês passado', swatch: <span className="h-0 w-4 border-t-2 border-dashed border-ink-soft" /> }] : []),
        ]}
      />
      <div
        className="relative"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const day = Math.round(((e.clientX - r.left) / r.width) * (pace.length - 1)) + 1
          setHover(Math.min(pace.length, Math.max(1, day)))
        }}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-32 w-full overflow-visible">
          <line x1="0" x2={W} y1={H - 1} y2={H - 1} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
          {hasPrev && (
            <path
              d={path(pace.map((p) => ({ day: p.day, v: p.previousCents ?? 0 })))}
              fill="none"
              stroke="var(--ink-soft)"
              strokeWidth="2"
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path d={path(current.map((p) => ({ day: p.day, v: p.currentCents })))} fill="none" stroke="var(--chart-out)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="var(--ink-soft)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
        {/* Ponto final (>= 8 px) com anel da superfície, fora do SVG para não deformar. */}
        {now && (
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-chart-out ring-2 ring-bg"
            style={{ left: `${(x(now.day) / W) * 100}%`, top: `${(y(now.currentCents) / H) * 100}%` }}
          />
        )}
        {h && (
          <div
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-btn bg-surface px-3 py-2 text-caption whitespace-nowrap shadow-float"
            style={{ left: `${Math.min(85, Math.max(15, (x(h.day) / W) * 100))}%` }}
          >
            <div className="text-ink">dia {h.day}</div>
            {h.day <= lastDay && <div className="text-ink">este mês {brl(h.currentCents)}</div>}
            {h.previousCents !== null && <div className="text-ink-soft">mês passado {brl(h.previousCents)}</div>}
          </div>
        )}
      </div>
      <div className="flex justify-between text-caption text-ink-soft">
        <span>dia 1</span>
        <span>dia {pace.length}</span>
      </div>
    </ChartCard>
  )
}

// 2. Gasto por categoria ----------------------------------------------------

export function CategoryBars({
  metrics,
  categories,
  selected,
  onSelect,
}: {
  metrics: Metrics
  categories: Category[]
  selected: string | null | undefined
  onSelect: (id: string | null | undefined) => void
}) {
  const rows = metrics.byCategory.filter((r) => r.spentCents > 0 || r.budgetCents)
  const max = Math.max(1, ...rows.map((r) => Math.max(r.spentCents, r.budgetCents ?? 0)))
  const name = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Sem categoria'
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="graf-categorias" className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 id="graf-categorias" className="text-title">
          Por categoria
        </h2>
        <p className="text-caption text-ink-soft">Toque numa categoria para filtrar a lista. O traço marca a meta; vermelho só quando passou dela.</p>
      </div>
      <ul className="flex flex-col gap-1">
        {rows.map((r) => {
          const over = r.budgetCents !== null && r.spentCents > r.budgetCents
          const isSel = selected !== undefined && selected === r.categoryId
          return (
            <li key={r.categoryId ?? 'none'}>
              <button
                type="button"
                aria-pressed={isSel}
                onClick={() => onSelect(isSel ? undefined : r.categoryId)}
                className={`w-full rounded-btn px-2 py-2 text-left ${isSel ? 'bg-surface-2' : ''}`}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-body">{name(r.categoryId)}</span>
                  <span className="shrink-0 text-body tabular-nums">
                    {brl(r.spentCents)}
                    {r.budgetCents !== null && <span className="text-ink-soft"> de {brl(r.budgetCents)}</span>}
                  </span>
                </span>
                <span className="relative mt-1.5 block h-2" aria-hidden="true">
                  {/* Vermelho só quando passou da meta; dentro da meta, a cor de "entrou"; sem meta, neutro. */}
                  <span
                    className={`absolute inset-y-0 left-0 rounded-r-[4px] ${over ? 'bg-chart-out' : r.budgetCents !== null ? 'bg-chart-in' : 'bg-ink-soft'}`}
                    style={{ width: `${(r.spentCents / max) * 100}%` }}
                  />
                  {r.budgetCents !== null && (
                    <span className="absolute -inset-y-1 w-0.5 rounded-pill bg-ink" style={{ left: `${(r.budgetCents / max) * 100}%` }} />
                  )}
                </span>
                {over && <span className="mt-1 block text-caption text-expense">passou {brl(r.spentCents - r.budgetCents!)} da meta</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// 3. Últimos 6 meses ------------------------------------------------------

export function HistoryChart({ metrics }: { metrics: Metrics }) {
  const [focus, setFocus] = useState<number | null>(null)
  const hist = metrics.history
  const max = Math.max(1, ...hist.map((h) => Math.max(h.incomeCents, h.expenseCents)))
  const last = hist[hist.length - 1]
  const f = focus !== null ? hist[focus] : null
  return (
    <ChartCard
      title="Últimos 6 meses"
      summary={last ? `Em ${monthName(last.month)}: entrou ${brl(last.incomeCents)}, saiu ${brl(last.expenseCents)}, sobrou ${brl(last.freeCents)}` : ''}
      table={
        <>
          <caption>Entrou, saiu e sobrou por mês</caption>
          <thead>
            <tr>
              <th>Mês</th>
              <th>Entrou</th>
              <th>Saiu</th>
              <th>Sobrou</th>
            </tr>
          </thead>
          <tbody>
            {hist.map((h) => (
              <tr key={h.month}>
                <td>{monthName(h.month)}</td>
                <td>{formatBRL(h.incomeCents)}</td>
                <td>{formatBRL(h.expenseCents)}</td>
                <td>{formatBRL(h.freeCents)}</td>
              </tr>
            ))}
          </tbody>
        </>
      }
    >
      <Legend
        items={[
          { label: 'Entrou', swatch: <span className="size-2.5 rounded-[2px] bg-chart-in" /> },
          { label: 'Saiu', swatch: <span className="size-2.5 rounded-[2px] bg-chart-out" /> },
          { label: 'Sobrou: embaixo de cada mês' },
        ]}
      />
      <div className="relative">
        <div className="flex h-32 items-end gap-2 border-b border-line">
          {hist.map((h, i) => (
            <div
              key={h.month}
              className="flex h-full flex-1 items-end justify-center gap-[2px]"
              onPointerEnter={() => setFocus(i)}
              onPointerLeave={() => setFocus(null)}
            >
              <span className="w-2.5 rounded-t-[4px] bg-chart-in sm:w-3.5" style={{ height: `${(h.incomeCents / max) * 100}%` }} />
              <span className="w-2.5 rounded-t-[4px] bg-chart-out sm:w-3.5" style={{ height: `${(h.expenseCents / max) * 100}%` }} />
            </div>
          ))}
        </div>
        {f && (
          <div className="pointer-events-none absolute top-0 right-0 rounded-btn bg-surface px-3 py-2 text-caption shadow-float">
            <div className="text-ink">{monthName(f.month)}</div>
            <div className="text-ink">entrou {brl(f.incomeCents)}</div>
            <div className="text-ink">saiu {brl(f.expenseCents)}</div>
            <div className="text-ink-soft">sobrou {brl(f.freeCents)}</div>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        {hist.map((h) => (
          <div key={h.month} className="flex-1 text-center">
            <div className="text-caption text-ink-soft">{short(h.month)}</div>
            <div className={`text-caption tabular-nums ${h.freeCents < 0 ? 'text-expense' : 'text-ink'}`}>{compact(h.freeCents)}</div>
          </div>
        ))}
      </div>
    </ChartCard>
  )
}

// 4. Calendário do mês ----------------------------------------------------

const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

export function CalendarHeat({
  metrics,
  selectedDay,
  onSelectDay,
}: {
  metrics: Metrics
  selectedDay: ISODate | null
  onSelectDay: (d: ISODate | null) => void
}) {
  const [focus, setFocus] = useState<ISODate | null>(null)
  const days = metrics.daily
  if (days.length === 0) return null
  const offset = weekdayOf(days[0]!.date)
  // Degraus por quartil dos dias com gasto: um dia de aluguel não apaga o resto do mês.
  const spent = days.map((d) => d.expenseCents).filter((c) => c > 0).sort((a, b) => a - b)
  const q = (p: number) => spent[Math.min(spent.length - 1, Math.floor(p * spent.length))] ?? 0
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)]
  // Sequencial de um tom só (--chart-out) misturado à superfície em 4 degraus.
  const level = (c: number) => (c === 0 ? 0 : c <= q1 ? 1 : c <= q2 ? 2 : c <= q3 ? 3 : 4)
  // Teto de 60%: o número do dia, em --ink, mantém AA nos três temas.
  const mix = ['transparent', '12%', '25%', '40%', '60%']
  const top = [...days].sort((a, b) => b.expenseCents - a.expenseCents)[0]
  const shown = days.find((d) => d.date === (focus ?? selectedDay))

  return (
    <section aria-labelledby="graf-calendario" className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 id="graf-calendario" className="text-title">
          Dia a dia
        </h2>
        <p className="text-caption text-ink-soft">
          {top && top.expenseCents > 0 ? `Dia que mais saiu: ${Number(top.date.slice(8))}, ${brl(top.expenseCents)}. ` : ''}Toque num dia para filtrar.
        </p>
      </div>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Gasto por dia">
        {WEEK.map((w, i) => (
          <span key={i} className="text-center text-caption text-ink-soft" aria-hidden="true">
            {w}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`e${i}`} aria-hidden="true" />
        ))}
        {days.map((d) => {
          const lv = level(d.expenseCents)
          const sel = selectedDay === d.date
          return (
            <button
              key={d.date}
              type="button"
              aria-pressed={sel}
              aria-label={`${Number(d.date.slice(8))}/${d.date.slice(5, 7)}: ${d.expenseCents ? formatBRL(d.expenseCents) : 'nada'}`}
              onClick={() => onSelectDay(sel ? null : d.date)}
              onPointerEnter={() => setFocus(d.date)}
              onPointerLeave={() => setFocus(null)}
              onFocus={() => setFocus(d.date)}
              onBlur={() => setFocus(null)}
              className={`grid aspect-square min-h-9 place-items-center rounded-[6px] text-caption text-ink tabular-nums ${
                sel ? 'ring-2 ring-ink' : lv === 0 ? 'ring-1 ring-line' : ''
              }`}
              style={lv ? { background: `color-mix(in oklab, var(--chart-out) ${mix[lv]}, var(--surface))` } : undefined}
            >
              {Number(d.date.slice(8))}
            </button>
          )
        })}
      </div>
      <p className="min-h-[18px] text-caption text-ink-soft" aria-live="polite">
        {shown ? `${Number(shown.date.slice(8))}/${shown.date.slice(5, 7)} · ${shown.expenseCents ? brl(shown.expenseCents) : 'nada'}` : ''}
      </p>
    </section>
  )
}
