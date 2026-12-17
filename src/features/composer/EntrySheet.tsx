import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { parseAmount } from '@shared/money.ts'
import type { Category, EntryOverrides, PaymentMethod } from '@shared/types.ts'
import { Button } from '@/components/Button.tsx'
import { Chip } from '@/components/Chip.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { formatBRL } from '@/lib/format.ts'
import type { EffectiveEntry, EntryExtras } from './entry.ts'
import type { SheetField } from './PreviewChips.tsx'

interface Props {
  open: boolean
  focus: SheetField | null
  entry: EffectiveEntry
  extras: EntryExtras
  categories: Category[]
  methods: PaymentMethod[]
  onOverride: (o: EntryOverrides) => void
  onExtras: (e: EntryExtras) => void
  onClose: () => void
  onSubmit: () => void
}

const fieldInput =
  'min-h-11 w-full rounded-btn bg-surface-2 px-3 text-body text-ink outline-none placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-accent-ink'

function Field({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-2">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-caption text-ink-soft">
          {label}
        </label>
      ) : (
        <span className="text-caption text-ink-soft">{label}</span>
      )}
      {children}
    </div>
  )
}

const centsToInput = (c: number | null) => (c === null ? '' : formatBRL(c).replace('R$ ', ''))

/** Formulário completo do lançamento, para os casos raros (spec 5.2, passo 6). */
export function EntrySheet({ open, focus, entry, extras, categories, methods, onOverride, onExtras, onClose, onSubmit }: Props) {
  const ids = { amount: useId(), title: useId(), date: useId(), inst: useId(), note: useId() }
  // null = mostra o valor atual; texto = o que o usuário está digitando no campo.
  const [amountDraft, setAmountDraft] = useState<string | null>(null)
  const amountText = amountDraft ?? centsToInput(entry.amountCents)
  const bodyRef = useRef<HTMLDivElement>(null)
  // Marca se a pessoa já tocou ou digitou no formulário desde que ele abriu.
  const touched = useRef(false)

  // Ao abrir, leva o foco ao campo da ficha tocada.
  useEffect(() => {
    if (!open) return
    touched.current = false
    const t = setTimeout(() => {
      // Se a pessoa já foi para outro campo do formulário, não rouba o foco dela.
      if (touched.current) return
      bodyRef.current?.querySelector<HTMLElement>(`[data-field="${focus ?? 'amount'}"]`)?.focus()
    }, 50)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, [open])

  const activeCats = categories.filter((c) => !c.archivedAt)
  const activeMethods = methods.filter((m) => !m.archivedAt)
  const inst = entry.installments
  const amountInvalid = amountText.trim() !== '' && parseAmount(amountText) === null

  return (
    <Sheet
      open={open}
      onClose={() => {
        setAmountDraft(null)
        onClose()
      }}
      title="Lançamento"
      footer={
        <Button
          className="w-full"
          onClick={() => {
            setAmountDraft(null)
            onSubmit()
          }}
          disabled={entry.amountCents === null}
        >
          Lançar
        </Button>
      }
    >
      <div
        ref={bodyRef}
        className="flex flex-col gap-6 pt-2"
        onPointerDownCapture={() => (touched.current = true)}
        onKeyDownCapture={() => (touched.current = true)}
      >
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field label="Valor (R$)" htmlFor={ids.amount}>
            <input
              id={ids.amount}
              data-field="amount"
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              aria-invalid={amountInvalid || undefined}
              onChange={(e) => {
                setAmountDraft(e.target.value)
                const c = parseAmount(e.target.value)
                if (c !== null && c > 0) onOverride({ amountCents: c })
              }}
              className={`${fieldInput} tabular-nums`}
            />
          </Field>
          <div className="flex gap-2" role="group" aria-label="Tipo">
            <Chip data-field="kind" selected={entry.kind === 'expense'} onClick={() => onOverride({ kind: 'expense' })}>
              Despesa
            </Chip>
            <Chip selected={entry.kind === 'income'} onClick={() => onOverride({ kind: 'income', installments: null })}>
              Receita
            </Chip>
          </div>
        </div>
        {amountInvalid && <p className="-mt-4 text-caption text-accent-ink">Valor não entendido. Ex.: 32,50</p>}

        <Field label="Título" htmlFor={ids.title}>
          <input
            id={ids.title}
            value={entry.title}
            placeholder={categories.find((c) => c.id === entry.categoryId)?.name ?? 'Lançamento'}
            onChange={(e) => onOverride({ title: e.target.value })}
            className={fieldInput}
          />
        </Field>

        <Field label="Categoria">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Categoria">
            {activeCats.map((c, i) => (
              <Chip
                key={c.id}
                data-field={i === 0 ? 'category' : undefined}
                selected={entry.categoryId === c.id}
                onClick={() => onOverride({ categoryId: c.id })}
              >
                {c.name}
              </Chip>
            ))}
            <Chip selected={entry.categoryId === null} onClick={() => onOverride({ categoryId: null })}>
              Sem categoria
            </Chip>
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Data" htmlFor={ids.date}>
            <input
              id={ids.date}
              data-field="date"
              type="date"
              value={entry.date}
              onChange={(e) => e.target.value && onOverride({ date: e.target.value })}
              className={fieldInput}
            />
          </Field>
          {entry.kind === 'expense' && (
            <Field label="Parcelas" htmlFor={ids.inst}>
              <select
                id={ids.inst}
                data-field="installments"
                value={inst?.count ?? 1}
                onChange={(e) => {
                  const count = Number(e.target.value)
                  onOverride({ installments: count < 2 ? null : { count, mode: inst?.mode ?? 'total' } })
                }}
                className={fieldInput}
              >
                <option value={1}>À vista</option>
                {Array.from({ length: 23 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n}>
                    {n}x
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {inst && (
          <p className="-mt-4 text-caption text-ink-soft">
            {inst.mode === 'total' ? 'O valor é o total, dividido nas parcelas.' : 'O valor é de cada parcela.'} Parcelas
            vão para o cartão de crédito.
          </p>
        )}

        <Field label="Forma de pagamento">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Forma de pagamento">
            {activeMethods.map((m, i) => (
              <Chip
                key={m.id}
                data-field={i === 0 ? 'method' : undefined}
                selected={entry.paymentMethodId === m.id}
                onClick={() => onOverride({ paymentMethodId: m.id })}
              >
                {m.name}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Situação">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Situação">
            <Chip selected={extras.status === 'paid'} onClick={() => onExtras({ ...extras, status: extras.status === 'paid' ? undefined : 'paid' })}>
              Pago
            </Chip>
            <Chip
              selected={extras.status === 'pending'}
              onClick={() => onExtras({ ...extras, status: extras.status === 'pending' ? undefined : 'pending' })}
            >
              Pendente
            </Chip>
            {!extras.status && <span className="text-caption text-ink-soft">automático pela forma e pela data</span>}
          </div>
        </Field>

        <Field label="Nota" htmlFor={ids.note}>
          <textarea
            id={ids.note}
            rows={2}
            value={extras.note ?? ''}
            onChange={(e) => onExtras({ ...extras, note: e.target.value })}
            className={`${fieldInput} py-2`}
          />
        </Field>
      </div>
    </Sheet>
  )
}
