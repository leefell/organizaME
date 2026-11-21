import { useState } from 'react'
import { parseAmount } from '@shared/money.ts'
import type { Category, PaymentMethod, PayKind, Recurrence } from '@shared/types.ts'
import {
  useCategories,
  useCreateCategory,
  useCreatePaymentMethod,
  useCreateRecurrence,
  useDeleteCategory,
  useDeletePaymentMethod,
  useDeleteRecurrence,
  usePaymentMethods,
  useRecurrences,
  useUpdateCategory,
  useUpdatePaymentMethod,
  useUpdateRecurrence,
} from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { Chip } from '@/components/Chip.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { useToday } from '@/lib/clock.ts'
import { formatBRL } from '@/lib/format.ts'
import { FormError, ItemRow, Section, SelectField, TextField } from './ui.tsx'
import { splitWords } from './ui-utils.ts'

const COLORS = ['#C8431F', '#F2A541', '#E86F8E', '#4F6B2A', '#4A4E9C']
const centsText = (c: number | null) => (c === null ? '' : formatBRL(c).replace('R$ ', ''))
const optionalCents = (s: string) => (s.trim() === '' ? null : parseAmount(s))

// Categorias ------------------------------------------------------------

export function CategoriesSection() {
  const list = useCategories()
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const cats = list.data ?? []
  return (
    <Section title="Categorias" action={<Button variant="plain" onClick={() => setEditing('new')}>Nova categoria</Button>}>
      <ul>
        {cats.map((c) => (
          <ItemRow
            key={c.id}
            title={`${c.emoji ? `${c.emoji} ` : ''}${c.name}`}
            meta={[c.archivedAt ? 'arquivada' : null, c.keywords.length ? c.keywords.slice(0, 4).join(', ') : 'sem palavras-chave'].filter(Boolean).join(' · ')}
            right={c.monthlyBudgetCents !== null ? `meta ${formatBRL(c.monthlyBudgetCents, { hideZeroCents: true })}` : undefined}
            onClick={() => setEditing(c)}
          />
        ))}
      </ul>
      {cats.length === 0 && list.isSuccess && <p className="text-body text-ink-soft">Nenhuma categoria ainda. Crie a primeira para o leitor aprender.</p>}
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nova categoria' : 'Categoria'}>
        {editing !== null && <CategoryForm key={editing === 'new' ? 'new' : editing.id} cat={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </Section>
  )
}

function CategoryForm({ cat, onDone }: { cat: Category | null; onDone: () => void }) {
  const create = useCreateCategory()
  const update = useUpdateCategory()
  const remove = useDeleteCategory()
  const [name, setName] = useState(cat?.name ?? '')
  const [emoji, setEmoji] = useState(cat?.emoji ?? '')
  const [color, setColor] = useState(cat?.color ?? COLORS[0]!)
  const [keywords, setKeywords] = useState(cat?.keywords.join(', ') ?? '')
  const [budget, setBudget] = useState(centsText(cat?.monthlyBudgetCents ?? null))
  const budgetCents = optionalCents(budget)
  const valid = name.trim() !== '' && (budget.trim() === '' || budgetCents !== null)
  const error = create.error ?? update.error ?? remove.error

  function save() {
    const body = { name: name.trim(), emoji: emoji.trim(), color, keywords: splitWords(keywords), monthlyBudgetCents: budgetCents }
    if (cat) update.mutate({ id: cat.id, ...body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-5 pt-2">
      <div className="grid grid-cols-[1fr_88px] gap-3">
        <TextField label="Nome" value={name} onChange={setName} />
        <TextField label="Emoji" value={emoji} onChange={setEmoji} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-caption text-ink-soft">Cor</span>
        <div className="flex gap-3" role="radiogroup" aria-label="Cor">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              onClick={() => setColor(c)}
              className={`size-11 rounded-pill ${color === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <TextField label="Palavras-chave" value={keywords} onChange={setKeywords} hint="Separadas por vírgula. O leitor usa para adivinhar a categoria." />
      <TextField label="Meta mensal (R$, opcional)" value={budget} onChange={setBudget} inputMode="decimal" />
      <FormError error={error} />
      <Button onClick={save} disabled={!valid || create.isPending || update.isPending}>
        Salvar
      </Button>
      {cat && (
        <div className="flex flex-wrap gap-2">
          {cat.archivedAt ? (
            <Button variant="plain" onClick={() => update.mutate({ id: cat.id, archived: false }, { onSuccess: onDone })}>
              Desarquivar
            </Button>
          ) : (
            <Button variant="plain" onClick={() => remove.mutate(cat.id, { onSuccess: onDone })}>
              Apagar (arquiva se estiver em uso)
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

// Formas de pagamento -----------------------------------------------------

const KINDS: { value: PayKind; label: string }[] = [
  { value: 'pix', label: 'Pix' },
  { value: 'debit', label: 'Débito' },
  { value: 'cash', label: 'Dinheiro' },
  { value: 'credit', label: 'Crédito' },
]

export function MethodsSection() {
  const list = usePaymentMethods()
  const [editing, setEditing] = useState<PaymentMethod | 'new' | null>(null)
  return (
    <Section title="Formas de pagamento e cartões" action={<Button variant="plain" onClick={() => setEditing('new')}>Nova forma</Button>}>
      <ul>
        {(list.data ?? []).map((m) => (
          <ItemRow
            key={m.id}
            title={m.name}
            meta={[
              KINDS.find((k) => k.value === m.kind)?.label,
              m.kind === 'credit' ? `fecha dia ${m.closingDay}, vence dia ${m.dueDay}` : null,
              m.archivedAt ? 'arquivada' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            onClick={() => setEditing(m)}
          />
        ))}
      </ul>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nova forma de pagamento' : 'Forma de pagamento'}>
        {editing !== null && <MethodForm key={editing === 'new' ? 'new' : editing.id} pm={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </Section>
  )
}

function MethodForm({ pm, onDone }: { pm: PaymentMethod | null; onDone: () => void }) {
  const create = useCreatePaymentMethod()
  const update = useUpdatePaymentMethod()
  const remove = useDeletePaymentMethod()
  const [name, setName] = useState(pm?.name ?? '')
  const [kind, setKind] = useState<PayKind>(pm?.kind ?? 'credit')
  const [aliases, setAliases] = useState(pm?.aliases.join(', ') ?? '')
  const [closing, setClosing] = useState(pm?.closingDay?.toString() ?? '')
  const [due, setDue] = useState(pm?.dueDay?.toString() ?? '')
  const [limit, setLimit] = useState(centsText(pm?.limitCents ?? null))
  const credit = kind === 'credit'
  const day = (s: string) => {
    const n = Number(s)
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
  }
  const limitCents = optionalCents(limit)
  const valid = name.trim() !== '' && (!credit || (day(closing) !== null && day(due) !== null && (limit.trim() === '' || limitCents !== null)))
  const error = create.error ?? update.error ?? remove.error

  function save() {
    const body = {
      name: name.trim(),
      kind,
      aliases: splitWords(aliases),
      closingDay: credit ? day(closing) : null,
      dueDay: credit ? day(due) : null,
      limitCents: credit ? limitCents : null,
    }
    if (pm) update.mutate({ id: pm.id, ...body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-5 pt-2">
      <TextField label="Nome" value={name} onChange={setName} placeholder="Nubank" />
      <div className="flex flex-col gap-2">
        <span className="text-caption text-ink-soft">Tipo</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo">
          {KINDS.map((k) => (
            <Chip key={k.value} selected={kind === k.value} onClick={() => setKind(k.value)}>
              {k.label}
            </Chip>
          ))}
        </div>
      </div>
      <TextField label="Apelidos para o leitor" value={aliases} onChange={setAliases} hint="Separados por vírgula. Ex.: nu, roxinho" />
      {credit && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Dia do fechamento" value={closing} onChange={setClosing} inputMode="numeric" />
            <TextField label="Dia do vencimento" value={due} onChange={setDue} inputMode="numeric" />
          </div>
          <TextField label="Limite (R$, opcional)" value={limit} onChange={setLimit} inputMode="decimal" />
        </>
      )}
      <FormError error={error} />
      <Button onClick={save} disabled={!valid || create.isPending || update.isPending}>
        Salvar
      </Button>
      {pm && !pm.archivedAt && (
        <Button variant="plain" onClick={() => remove.mutate(pm.id, { onSuccess: onDone })}>
          Apagar (arquiva se estiver em uso)
        </Button>
      )}
    </div>
  )
}

// Contas fixas ------------------------------------------------------------

export function RecurrencesSection() {
  const list = useRecurrences()
  const cats = useCategories()
  const [editing, setEditing] = useState<Recurrence | 'new' | null>(null)
  return (
    <Section title="Contas fixas e salário" action={<Button variant="plain" onClick={() => setEditing('new')}>Nova conta fixa</Button>}>
      <ul>
        {(list.data ?? []).map((r) => (
          <ItemRow
            key={r.id}
            title={r.title}
            meta={[`todo dia ${r.dayOfMonth}`, cats.data?.find((c) => c.id === r.categoryId)?.name, r.active ? null : 'pausada'].filter(Boolean).join(' · ')}
            right={`${r.kind === 'income' ? '+' : '−'}${formatBRL(r.amountCents)}`}
            onClick={() => setEditing(r)}
          />
        ))}
      </ul>
      {list.isSuccess && (list.data ?? []).length === 0 && <p className="text-body text-ink-soft">Salário, aluguel e assinaturas entram aqui e aparecem sozinhos em cada mês.</p>}
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nova conta fixa' : 'Conta fixa'}>
        {editing !== null && <RecurrenceForm key={editing === 'new' ? 'new' : editing.id} rec={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </Section>
  )
}

function RecurrenceForm({ rec, onDone }: { rec: Recurrence | null; onDone: () => void }) {
  const today = useToday()
  const cats = useCategories()
  const methods = usePaymentMethods()
  const create = useCreateRecurrence()
  const update = useUpdateRecurrence()
  const remove = useDeleteRecurrence()
  const [title, setTitle] = useState(rec?.title ?? '')
  const [amount, setAmount] = useState(centsText(rec?.amountCents ?? null))
  const [kind, setKind] = useState(rec?.kind ?? 'expense')
  const [categoryId, setCategoryId] = useState(rec?.categoryId ?? '')
  const [methodId, setMethodId] = useState(rec?.paymentMethodId ?? '')
  const [dayText, setDayText] = useState(rec?.dayOfMonth.toString() ?? '')
  const [startsOn, setStartsOn] = useState(rec?.startsOn ?? today)
  const [endsOn, setEndsOn] = useState(rec?.endsOn ?? '')
  const [active, setActive] = useState(rec?.active ?? true)
  const cents = parseAmount(amount)
  const dayN = Number(dayText)
  const valid = title.trim() !== '' && cents !== null && cents > 0 && Number.isInteger(dayN) && dayN >= 1 && dayN <= 31 && !!startsOn
  const error = create.error ?? update.error ?? remove.error

  function save() {
    const body = {
      title: title.trim(),
      amountCents: cents!,
      kind,
      categoryId: categoryId || null,
      paymentMethodId: methodId || null,
      dayOfMonth: dayN,
      startsOn,
      endsOn: endsOn || null,
      active,
    }
    if (rec) update.mutate({ id: rec.id, ...body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-5 pt-2">
      <TextField label="Título" value={title} onChange={setTitle} placeholder="Aluguel" />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Valor (R$)" value={amount} onChange={setAmount} inputMode="decimal" />
        <TextField label="Dia do mês" value={dayText} onChange={setDayText} inputMode="numeric" />
      </div>
      <div className="flex gap-2" role="group" aria-label="Tipo">
        <Chip selected={kind === 'expense'} onClick={() => setKind('expense')}>
          Despesa
        </Chip>
        <Chip selected={kind === 'income'} onClick={() => setKind('income')}>
          Receita
        </Chip>
      </div>
      <SelectField
        label="Categoria"
        value={categoryId}
        onChange={setCategoryId}
        options={[{ value: '', label: 'Sem categoria' }, ...(cats.data ?? []).filter((c) => !c.archivedAt).map((c) => ({ value: c.id, label: c.name }))]}
      />
      <SelectField
        label="Forma de pagamento"
        value={methodId}
        onChange={setMethodId}
        options={[{ value: '', label: 'Nenhuma' }, ...(methods.data ?? []).filter((m) => !m.archivedAt).map((m) => ({ value: m.id, label: m.name }))]}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Começa em" value={startsOn} onChange={setStartsOn} type="date" />
        <TextField label="Termina em (opcional)" value={endsOn} onChange={setEndsOn} type="date" />
      </div>
      <label className="flex items-center gap-3">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-5 accent-[var(--accent)]" />
        <span className="text-body">Ativa</span>
      </label>
      <FormError error={error} />
      <Button onClick={save} disabled={!valid || create.isPending || update.isPending}>
        Salvar
      </Button>
      {rec && (
        <Button variant="plain" onClick={() => remove.mutate(rec.id, { onSuccess: onDone })}>
          Apagar conta fixa
        </Button>
      )}
    </div>
  )
}
