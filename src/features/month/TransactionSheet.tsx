import { useId, useState } from 'react'
import { parseAmount } from '@shared/money.ts'
import type { Category, PaymentMethod, Transaction } from '@shared/types.ts'
import { useDeleteInstallmentPlan, useDeleteTransaction, useUpdateTransaction } from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { Chip } from '@/components/Chip.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { formatBRL } from '@/lib/format.ts'

const fieldInput =
  'min-h-11 w-full rounded-btn bg-surface-2 px-3 text-body text-ink outline-none focus-visible:outline-2 focus-visible:outline-accent-ink'

/** Edição completa de um lançamento: sheet no celular, painel lateral no desktop. */
export function TransactionSheet({
  tx,
  categories,
  methods,
  onClose,
}: {
  tx: Transaction | null
  categories: Category[]
  methods: PaymentMethod[]
  onClose: () => void
}) {
  return (
    <Sheet open={!!tx} onClose={onClose} title="Editar lançamento">
      {tx && <Form key={tx.id} tx={tx} categories={categories} methods={methods} onDone={onClose} />}
    </Sheet>
  )
}

function Form({ tx, categories, methods, onDone }: { tx: Transaction; categories: Category[]; methods: PaymentMethod[]; onDone: () => void }) {
  const update = useUpdateTransaction()
  const remove = useDeleteTransaction()
  const removePlan = useDeleteInstallmentPlan()
  const [title, setTitle] = useState(tx.title)
  const [amount, setAmount] = useState(formatBRL(tx.amountCents).replace('R$ ', ''))
  const [date, setDate] = useState(tx.date)
  const [categoryId, setCategoryId] = useState(tx.categoryId)
  const [methodId, setMethodId] = useState(tx.paymentMethodId)
  const [status, setStatus] = useState(tx.status)
  const [note, setNote] = useState(tx.note ?? '')
  const [confirm, setConfirm] = useState<'one' | 'plan' | null>(null)
  const ids = { title: useId(), amount: useId(), date: useId(), note: useId() }
  const cents = parseAmount(amount)
  const valid = title.trim() !== '' && cents !== null && cents > 0

  function save() {
    if (!valid) return
    update.mutate(
      { id: tx.id, title: title.trim(), amountCents: cents!, date, categoryId, paymentMethodId: methodId, status, note: note.trim() || null },
      { onSuccess: onDone },
    )
  }

  function del(kind: 'one' | 'plan') {
    if (confirm !== kind) return setConfirm(kind)
    if (kind === 'plan' && tx.installmentPlanId) removePlan.mutate(tx.installmentPlanId, { onSuccess: onDone })
    else remove.mutate(tx.id, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-6 pt-2">
      <div className="flex flex-col gap-2">
        <label htmlFor={ids.title} className="text-caption text-ink-soft">
          Título
        </label>
        <input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} className={fieldInput} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.amount} className="text-caption text-ink-soft">
            Valor (R$)
          </label>
          <input
            id={ids.amount}
            inputMode="decimal"
            value={amount}
            aria-invalid={cents === null || undefined}
            onChange={(e) => setAmount(e.target.value)}
            className={`${fieldInput} tabular-nums`}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.date} className="text-caption text-ink-soft">
            Data
          </label>
          <input id={ids.date} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={fieldInput} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-caption text-ink-soft">Categoria</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Categoria">
          {categories
            .filter((c) => !c.archivedAt || c.id === categoryId)
            .map((c) => (
              <Chip key={c.id} selected={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
                {c.name}
              </Chip>
            ))}
          <Chip selected={categoryId === null} onClick={() => setCategoryId(null)}>
            Sem categoria
          </Chip>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-caption text-ink-soft">Forma de pagamento</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Forma de pagamento">
          {methods
            .filter((m) => !m.archivedAt || m.id === methodId)
            .map((m) => (
              <Chip key={m.id} selected={methodId === m.id} onClick={() => setMethodId(m.id)}>
                {m.name}
              </Chip>
            ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-caption text-ink-soft">Situação</span>
        <div className="flex gap-2" role="group" aria-label="Situação">
          <Chip selected={status === 'paid'} onClick={() => setStatus('paid')}>
            Pago
          </Chip>
          <Chip selected={status === 'pending'} onClick={() => setStatus('pending')}>
            Pendente
          </Chip>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={ids.note} className="text-caption text-ink-soft">
          Nota
        </label>
        <textarea id={ids.note} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={`${fieldInput} py-2`} />
      </div>

      <Button onClick={save} disabled={!valid || update.isPending}>
        Salvar
      </Button>
      <div className="flex flex-wrap gap-2">
        <Button variant="plain" onClick={() => del('one')}>
          {confirm === 'one' ? 'Toque de novo para apagar' : tx.installmentPlanId ? 'Apagar esta parcela' : 'Apagar'}
        </Button>
        {tx.installmentPlanId && (
          <Button variant="plain" onClick={() => del('plan')}>
            {confirm === 'plan' ? `Toque de novo: apaga as ${tx.installmentCount} parcelas` : 'Apagar todas as parcelas'}
          </Button>
        )}
      </div>
      {tx.recurrenceId && <p className="-mt-4 text-caption text-ink-soft">Apagar esta conta fixa tira só este mês; os outros continuam.</p>}
    </div>
  )
}
