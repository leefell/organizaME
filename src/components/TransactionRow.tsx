import { motion } from 'motion/react'
import type { Category, Transaction } from '@shared/types.ts'
import { categoryName } from '@/features/composer/labels.ts'
import { formatBRL } from '@/lib/format.ts'
import { bouncy, useSpring } from '@/motion/springs.ts'

/**
 * Linha de lançamento: sem caixa, separada por uma linha --line. Despesa com
 * "−" em tinta, receita com "+" no destaque; pendente e previsto em tinta suave.
 * Com `onSelect`, a linha toda é um botão (abre a edição).
 */
export function TransactionRow({
  t,
  categories,
  onSelect,
}: {
  t: Transaction
  categories: Category[]
  onSelect?: (t: Transaction) => void
}) {
  const enter = useSpring('bouncy')
  const cat = categoryName(categories, t.categoryId)
  const sign = t.kind === 'income' ? '+' : '−'
  const soft = t.status === 'pending' || !!t.projected
  const meta = [
    cat ?? 'sem categoria',
    t.installmentCount ? `${t.installmentNumber}/${t.installmentCount}` : null,
    t.projected ? 'previsto' : t.status === 'pending' ? 'pendente' : null,
  ].filter(Boolean)

  const body = (
    <>
      <span className="min-w-0 text-left">
        <span className="block truncate text-body">{t.title}</span>
        <span className="block text-caption text-ink-soft">{meta.join(' · ')}</span>
      </span>
      <motion.span
        // Mesmo layoutId da ficha de valor do campo: o valor voa até aqui.
        layoutId={t.clientId ? `amount-${t.clientId}` : undefined}
        transition={{ layout: bouncy }}
        className={`shrink-0 tabular-nums whitespace-nowrap ${soft ? 'text-ink-soft' : t.kind === 'income' ? 'font-semibold text-accent-ink' : 'text-expense'}`}
      >
        <span aria-hidden="true">
          {sign}
          {formatBRL(t.amountCents)}
        </span>
        <span className="sr-only">{`${t.kind === 'income' ? 'mais' : 'menos'} ${formatBRL(t.amountCents)}`}</span>
      </motion.span>
    </>
  )

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -24, transition: { duration: 0.18 } }}
      transition={enter}
      className="border-b border-line"
    >
      {onSelect && !t.projected ? (
        <button type="button" onClick={() => onSelect(t)} className="flex w-full items-baseline justify-between gap-4 py-3">
          {body}
        </button>
      ) : (
        <div className="flex items-baseline justify-between gap-4 py-3">{body}</div>
      )}
    </motion.li>
  )
}
