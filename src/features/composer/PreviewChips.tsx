import { AnimatePresence, motion } from 'motion/react'
import type { Category, ISODate, PaymentMethod } from '@shared/types.ts'
import { Chip } from '@/components/Chip.tsx'
import { formatBRL } from '@/lib/format.ts'
import { useSpring } from '@/motion/springs.ts'
import { firstInstallmentCents, totalCents, type EffectiveEntry } from './entry.ts'
import { categoryName, dateLabel, lastInstallmentLabel, methodName } from './labels.ts'

export type SheetField = 'amount' | 'category' | 'date' | 'method' | 'installments' | 'kind'

interface Props {
  entry: EffectiveEntry
  clientId: string
  today: ISODate
  categories: Category[]
  methods: PaymentMethod[]
  onEdit: (field: SheetField) => void
  onPickCategory: (id: string) => void
}

/**
 * Prévia do leitor em fichas, recalculada a cada tecla. Tocar numa ficha abre
 * o formulário completo; com categoria incerta, as sugestões são tocáveis.
 */
export function PreviewChips({ entry, clientId, today, categories, methods, onEdit, onPickCategory }: Props) {
  const spring = useSpring('snappy')
  const item = {
    initial: { opacity: 0, scale: 0.9 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.9 },
    transition: spring,
  }
  // Sugestões ficam à vista (com a escolhida marcada) até o usuário escolher outra fora delas.
  const showSuggestions =
    entry.confidence === 'low' &&
    entry.suggestions.length > 1 &&
    (!entry.categoryChosen || (entry.categoryId !== null && entry.suggestions.includes(entry.categoryId)))
  const cat = categoryName(categories, entry.categoryId)
  const method = methodName(methods, entry.paymentMethodId)
  const inst = entry.installments

  return (
    <div className="-mx-gutter overflow-x-auto px-gutter [scrollbar-width:none]">
      <motion.div layout="position" className="flex w-max items-center gap-2 py-1" role="group" aria-label="Prévia do lançamento">
        <AnimatePresence mode="popLayout" initial={false}>
          {entry.amountCents !== null && (
            <motion.div key="amount" {...item}>
              <Chip onClick={() => onEdit('amount')} aria-label={`Valor ${formatBRL(entry.amountCents)}, editar`}>
                {entry.kind === 'income' && <span aria-hidden="true">+</span>}
                {/* layoutId: esta ficha "voa" até a linha nova da lista ao lançar. */}
                <motion.span layoutId={`amount-${clientId}`} transition={{ layout: spring }} className="tabular-nums">
                  {formatBRL(entry.amountCents)}
                </motion.span>
              </Chip>
            </motion.div>
          )}
          {inst && entry.amountCents !== null && (
            <motion.div key="inst" {...item}>
              <Chip onClick={() => onEdit('installments')} aria-label={`Parcelas ${inst.count} vezes, editar`}>
                {`${inst.count}x de ${formatBRL(firstInstallmentCents(entry.amountCents, inst))}`}
                {inst.mode === 'each' ? ` · total ${formatBRL(totalCents(entry.amountCents, inst))}` : ''}
                {` · última em ${lastInstallmentLabel(entry.date, inst.count)}`}
              </Chip>
            </motion.div>
          )}
          {entry.kind === 'income' && (
            <motion.div key="kind" {...item}>
              <Chip onClick={() => onEdit('kind')} aria-label="Tipo receita, editar">
                Receita
              </Chip>
            </motion.div>
          )}
          {showSuggestions ? (
            entry.suggestions.slice(0, 3).map((id) => (
              <motion.div key={`sug-${id}`} {...item}>
                <Chip
                  selected={id === entry.categoryId}
                  onClick={() => onPickCategory(id)}
                  aria-label={`Categoria ${categoryName(categories, id) ?? id}${id === entry.categoryId ? ', sugerida' : ''}`}
                >
                  {categoryName(categories, id) ?? id}
                </Chip>
              </motion.div>
            ))
          ) : (
            <motion.div key="cat" {...item}>
              <Chip muted={!cat} onClick={() => onEdit('category')} aria-label={`Categoria ${cat ?? 'nenhuma'}, editar`}>
                {cat ?? 'Sem categoria'}
              </Chip>
            </motion.div>
          )}
          <motion.div key="date" {...item}>
            <Chip onClick={() => onEdit('date')} aria-label={`Data ${dateLabel(entry.date, today)}, editar`}>
              {dateLabel(entry.date, today)}
            </Chip>
          </motion.div>
          <motion.div key="method" {...item}>
            <Chip muted={!method} onClick={() => onEdit('method')} aria-label={`Forma ${method ?? 'nenhuma'}, editar`}>
              {method ?? 'Sem forma'}
            </Chip>
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
