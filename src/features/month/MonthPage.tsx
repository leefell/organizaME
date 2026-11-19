import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { addMonthsToKey, monthName } from '@shared/dates.ts'
import type { MonthKey, Transaction } from '@shared/types.ts'
import { useMonth, useParserContext } from '@/api/queries.ts'
import { FreeExplanation } from '@/components/FreeExplanation.tsx'
import { NumberDisplay } from '@/components/NumberDisplay.tsx'
import { useCurrentMonth, useToday } from '@/lib/clock.ts'
import { formatBRL, isMonthKey } from '@/lib/format.ts'
import { usePrefersReducedMotion } from '@/lib/useMediaQuery.ts'
import { fade, gentle } from '@/motion/springs.ts'
import { CategoryBudgets, DayList, FixedAndInstallments, Statements } from './MonthSections.tsx'
import { TransactionSheet } from './TransactionSheet.tsx'

const arrow = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-btn text-title text-ink-soft'

/** Mês (spec 5.4): setas e deslize trocam de mês; desktop em duas colunas. */
export function MonthPage() {
  const { month } = useParams()
  const current = useCurrentMonth()
  if (!isMonthKey(month)) return <Navigate to={`/mes/${current}`} replace />
  return <MonthScreen month={month} />
}

function MonthScreen({ month }: { month: MonthKey }) {
  const navigate = useNavigate()
  const today = useToday()
  const year = Number(today.slice(0, 4))
  const view = useMonth(month)
  const ctx = useParserContext()
  const reduce = usePrefersReducedMotion()
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [explain, setExplain] = useState(false)
  // Direção da troca de mês (para o deslize): ajustada no render, sem efeito.
  const [nav, setNav] = useState({ month, direction: 1 })
  if (nav.month !== month) setNav({ month, direction: month > nav.month ? 1 : -1 })
  const direction = nav.direction

  const prev = addMonthsToKey(month, -1)
  const next = addMonthsToKey(month, 1)
  const categories = ctx.data?.categories ?? []
  const methods = ctx.data?.paymentMethods ?? []

  function onDragEnd(_: unknown, info: PanInfo) {
    if (info.offset.x < -80) navigate(`/mes/${next}`)
    else if (info.offset.x > 80) navigate(`/mes/${prev}`)
  }

  return (
    <section aria-labelledby="mes-titulo" className="flex flex-1 flex-col px-gutter pt-6 pb-16 lg:px-8">
      <div className="flex items-center justify-between gap-4 lg:justify-start">
        <Link to={`/mes/${prev}`} className={arrow} aria-label={`Mês anterior: ${monthLabel(prev, year)}`}>
          ←
        </Link>
        <h1 id="mes-titulo" className="text-heading lg:min-w-56 lg:text-center">
          {monthLabel(month, year)}
        </h1>
        <Link to={`/mes/${next}`} className={arrow} aria-label={`Próximo mês: ${monthLabel(next, year)}`}>
          →
        </Link>
      </div>

      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <motion.div
          key={month}
          custom={direction}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: direction * 48 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -48 }}
          transition={reduce ? fade : gentle}
          drag={reduce ? false : 'x'}
          dragDirectionLock
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragEnd={onDragEnd}
          className="mt-6"
        >
          {!view.data ? (
            view.isError ? (
              <p className="text-body text-ink-soft">Não deu para carregar este mês. Tente de novo em instantes.</p>
            ) : (
              <div className="h-40" aria-busy="true" aria-label="Carregando o mês" />
            )
          ) : (
            <>
              <dl className="grid grid-cols-3 gap-4 border-b border-line pb-6">
                <div>
                  <dt className="text-caption text-ink-soft">Entrou</dt>
                  <dd>
                    <NumberDisplay cents={view.data.totals.incomeCents} kind="income" size="title" hideZeroCents />
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-soft">Saiu</dt>
                  <dd>
                    <NumberDisplay cents={view.data.totals.expenseCents} kind="expense" size="title" hideZeroCents />
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-soft">Livres</dt>
                  <dd>
                    <button
                      type="button"
                      onClick={() => setExplain(true)}
                      className="text-left text-title font-semibold tabular-nums underline decoration-line decoration-2 underline-offset-4"
                      aria-label={`${formatBRL(view.data.totals.freeCents)} livres. Ver o cálculo`}
                    >
                      {formatBRL(view.data.totals.freeCents, { hideZeroCents: true }).replace('-', '−')}
                    </button>
                  </dd>
                </div>
              </dl>

              <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:gap-12">
                <DayList view={view.data} today={today} categories={categories} onSelect={setEditing} />
                <aside className="mt-10 flex flex-col gap-10 lg:mt-0" aria-label="Resumo do mês">
                  <Statements view={view.data} methods={methods} />
                  <CategoryBudgets view={view.data} categories={categories} />
                  <FixedAndInstallments view={view.data} />
                </aside>
              </div>
              <FreeExplanation view={view.data} open={explain} onClose={() => setExplain(false)} />
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <TransactionSheet tx={editing} categories={categories} methods={methods} onClose={() => setEditing(null)} />
    </section>
  )
}

function monthLabel(month: MonthKey, referenceYear: number) {
  const y = Number(month.slice(0, 4))
  return y === referenceYear ? monthName(month) : `${monthName(month)} de ${y}`
}
