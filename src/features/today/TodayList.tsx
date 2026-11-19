import { AnimatePresence, motion } from 'motion/react'
import type { Category, Transaction } from '@shared/types.ts'
import { formatBRL } from '@/lib/format.ts'
import { bouncy, useSpring } from '@/motion/springs.ts'
import { categoryName } from '@/features/composer/labels.ts'
import { rowKey } from './today-utils.ts'


function Row({ t, categories }: { t: Transaction; categories: Category[] }) {
  const enter = useSpring('bouncy')
  const cat = categoryName(categories, t.categoryId)
  const sign = t.kind === 'income' ? '+' : '−'
  const soft = t.status === 'pending' || !!t.projected
  const meta = [
    cat ?? 'sem categoria',
    t.installmentCount ? `${t.installmentNumber}/${t.installmentCount}` : null,
    t.projected ? 'previsto' : t.status === 'pending' ? 'pendente' : null,
  ].filter(Boolean)

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -24, transition: { duration: 0.18 } }}
      transition={enter}
      className="flex items-baseline justify-between gap-4 border-b border-line py-3"
    >
      <div className="min-w-0">
        <div className="truncate text-body">{t.title}</div>
        <div className="text-caption text-ink-soft">{meta.join(' · ')}</div>
      </div>
      <motion.span
        // Mesmo layoutId da ficha de valor do campo: o valor voa até aqui.
        layoutId={t.clientId ? `amount-${t.clientId}` : undefined}
        transition={{ layout: bouncy }}
        className={`shrink-0 tabular-nums whitespace-nowrap ${soft ? 'text-ink-soft' : t.kind === 'income' ? 'font-semibold text-accent-ink' : ''}`}
      >
        <span aria-hidden="true">
          {sign}
          {formatBRL(t.amountCents)}
        </span>
        <span className="sr-only">{`${t.kind === 'income' ? 'mais' : 'menos'} ${formatBRL(t.amountCents)}`}</span>
      </motion.span>
    </motion.li>
  )
}

export function TodayList({ transactions, categories }: { transactions: Transaction[]; categories: Category[] }) {
  return (
    <section aria-labelledby="hoje-lista" className="mt-8">
      <h2 id="hoje-lista" className="flex items-center gap-3 text-caption text-ink-soft">
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
        hoje
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
      </h2>
      {transactions.length === 0 && (
        <p className="mt-6 max-w-sm text-body text-ink-soft">Nada lançado hoje. Escreva aqui embaixo, tipo 32 almoço.</p>
      )}
      {/* A lista existe mesmo vazia: assim o primeiro item do dia também entra com mola. */}
      <ul className="mt-1">
        <AnimatePresence initial={false}>
          {transactions.map((t) => (
            <Row key={rowKey(t)} t={t} categories={categories} />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}
