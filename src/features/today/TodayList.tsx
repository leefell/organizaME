import { AnimatePresence } from 'motion/react'
import type { Category, Transaction } from '@shared/types.ts'
import { TransactionRow } from '@/components/TransactionRow.tsx'
import { rowKey } from './today-utils.ts'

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
            <TransactionRow key={rowKey(t)} t={t} categories={categories} />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}
