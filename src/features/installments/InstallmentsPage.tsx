import { useId, useState, type FormEvent } from 'react'
import type { Category, InstallmentSummary, PaymentMethod } from '@shared/types.ts'
import { isApiError } from '@/api/client.ts'
import {
  useCreateInstallmentPlan,
  useDeleteInstallmentPlan,
  useInstallments,
  useParserContext,
  useUpdateInstallmentPlan,
} from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { useCurrentMonth } from '@/lib/clock.ts'
import { formatBRL } from '@/lib/format.ts'
import { parseCount, previewOf, shortMonth, withCount, withFirstMonth, withLastMonth, type PeriodState } from './form.ts'

const brl = (c: number) => formatBRL(c, { hideZeroCents: true })
const fieldInput =
  'min-h-11 w-full rounded-btn bg-surface-2 px-3 text-body text-ink outline-none placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-accent-ink'
const label = 'text-caption text-ink-soft'

/**
 * Parcelamentos (F10): compras parceladas no cartão de crédito, inclusive as
 * que começaram antes do app. Lista quieta, detalhe e formulário no Sheet.
 */
export function InstallmentsPage() {
  const list = useInstallments()
  const ctx = useParserContext()
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const methods = ctx.data?.paymentMethods ?? []
  const categories = ctx.data?.categories ?? []
  const data = list.data
  const active = (data ?? []).filter((s) => s.remainingCents > 0).sort((a, b) => a.lastMonth.localeCompare(b.lastMonth))
  const done = (data ?? []).filter((s) => s.remainingCents === 0)
  const owed = active.reduce((sum, s) => sum + s.remainingCents, 0)
  const opened = data?.find((s) => s.plan.id === openId) ?? null

  return (
    <section aria-labelledby="parcelamentos-titulo" className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-gutter pt-6 pb-16">
      <div>
        <h1 id="parcelamentos-titulo" className="text-title text-ink-soft">
          Parcelamentos
        </h1>
        {data ? (
          <>
            <p className="mt-1 text-figure tabular-nums lg:text-figure-lg">{brl(owed)}</p>
            <p className="text-body text-ink-soft">
              {active.length === 0
                ? 'nada a pagar em parcelas'
                : `ainda a pagar em ${active.length} ${active.length === 1 ? 'parcelamento' : 'parcelamentos'}`}
            </p>
          </>
        ) : list.isError ? (
          <p className="mt-2 text-body text-ink-soft">Não deu para carregar os parcelamentos. Tente de novo em instantes.</p>
        ) : (
          <div className="h-24" aria-busy="true" aria-label="Carregando os parcelamentos" />
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-title">Em andamento</h2>
          <Button variant="plain" onClick={() => setCreating(true)}>
            Novo parcelamento
          </Button>
        </div>
        {data && active.length === 0 && (
          <p className="text-body text-ink-soft">
            Nenhum parcelamento em andamento. Cadastre compras parceladas no cartão, inclusive as que começaram meses atrás.
          </p>
        )}
        <ul>
          {active.map((s) => (
            <PlanRow key={s.plan.id} summary={s} methods={methods} onOpen={() => setOpenId(s.plan.id)} />
          ))}
        </ul>
        {done.length > 0 && (
          <details className="mt-4">
            <summary className="min-h-11 cursor-pointer py-2 text-body text-ink-soft">Quitados ({done.length})</summary>
            <ul>
              {done.map((s) => (
                <PlanRow key={s.plan.id} summary={s} methods={methods} onOpen={() => setOpenId(s.plan.id)} />
              ))}
            </ul>
          </details>
        )}
      </div>

      <Sheet open={opened !== null} onClose={() => setOpenId(null)} title={opened?.plan.title ?? 'Parcelamento'}>
        {opened && (
          <PlanDetail key={opened.plan.id} summary={opened} methods={methods} categories={categories} onDeleted={() => setOpenId(null)} />
        )}
      </Sheet>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Novo parcelamento">
        {creating && (
          <InstallmentForm
            methods={methods}
            categories={categories}
            defaultCardId={ctx.data?.defaults.creditCardId ?? null}
            onDone={() => setCreating(false)}
          />
        )}
      </Sheet>
    </section>
  )
}

const cardName = (methods: PaymentMethod[], id: string | null) => methods.find((p) => p.id === id)?.name ?? 'Sem cartão'

function Progress({ summary, name }: { summary: InstallmentSummary; name: string }) {
  const ratio = summary.totalCount ? summary.paidCount / summary.totalCount : 0
  return (
    <span
      className="block h-1.5 overflow-hidden rounded-pill bg-line"
      role="progressbar"
      aria-label={`Parcelas pagas de ${name}`}
      aria-valuemin={0}
      aria-valuemax={summary.totalCount}
      aria-valuenow={summary.paidCount}
      aria-valuetext={`${summary.paidCount} de ${summary.totalCount} pagas`}
    >
      <span className="block h-full rounded-pill bg-accent" style={{ width: `${ratio * 100}%` }} />
    </span>
  )
}

function PlanRow({ summary: s, methods, onOpen }: { summary: InstallmentSummary; methods: PaymentMethod[]; onOpen: () => void }) {
  return (
    <li className="border-b border-line">
      <button type="button" onClick={onOpen} className="flex w-full flex-col gap-2 py-3 text-left">
        <span className="flex items-baseline justify-between gap-4">
          <span className="min-w-0">
            <span className="block truncate text-body">{s.plan.title}</span>
            <span className="block text-caption text-ink-soft">
              {cardName(methods, s.paymentMethodId)} · {s.paidCount} de {s.totalCount} pagas
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block text-body-strong tabular-nums">{brl(s.remainingCents)}</span>
            <span className="block text-caption text-ink-soft">
              {s.remainingCents > 0 ? `termina em ${shortMonth(s.lastMonth)}` : 'quitado'}
            </span>
          </span>
        </span>
        <Progress summary={s} name={s.plan.title} />
        {s.remainingCents > 0 && <span className="sr-only">Ainda deve {brl(s.remainingCents)}</span>}
      </button>
    </li>
  )
}

function PlanDetail({
  summary: s,
  methods,
  categories,
  onDeleted,
}: {
  summary: InstallmentSummary
  methods: PaymentMethod[]
  categories: Category[]
  onDeleted: () => void
}) {
  const update = useUpdateInstallmentPlan()
  const remove = useDeleteInstallmentPlan()
  const [title, setTitle] = useState(s.plan.title)
  const [categoryId, setCategoryId] = useState(s.plan.categoryId ?? '')
  const [confirming, setConfirming] = useState(false)
  const ids = { title: useId(), category: useId() }
  const changed = title.trim() !== s.plan.title || (categoryId || null) !== s.plan.categoryId
  const activeCategories = categories.filter((c) => !c.archivedAt || c.id === s.plan.categoryId)

  return (
    <div className="flex flex-col gap-6 pt-2">
      <div>
        <p className="text-body">
          {brl(s.plan.totalCents)} em {s.totalCount}x no {cardName(methods, s.paymentMethodId)}
        </p>
        <p className="text-caption text-ink-soft">
          {s.paidCount} de {s.totalCount} pagas · {s.remainingCents > 0 ? `ainda deve ${brl(s.remainingCents)} · termina em ${shortMonth(s.lastMonth)}` : 'quitado'}
        </p>
      </div>

      <div>
        <h3 className="text-body-strong">Parcelas</h3>
        <ol className="mt-1">
          {s.items.map((i) => (
            <li key={i.transactionId} className="flex items-baseline justify-between gap-4 border-b border-line py-2">
              <span className="text-body">
                <span className="tabular-nums">{i.number}</span>
                <span className="text-ink-soft"> · fatura de {shortMonth(i.statementMonth ?? i.date.slice(0, 7))}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`block text-body tabular-nums ${i.status === 'paid' ? 'text-ink-soft' : ''}`}>{formatBRL(i.amountCents)}</span>
                <span className="block text-caption text-ink-soft">{i.status === 'paid' ? 'paga' : 'pendente'}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!changed || !title.trim()) return
          update.mutate({ id: s.plan.id, title: title.trim(), categoryId: categoryId || null })
        }}
      >
        <h3 className="text-body-strong">Editar</h3>
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.title} className={label}>
            Descrição
          </label>
          <input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} className={fieldInput} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.category} className={label}>
            Categoria
          </label>
          <select id={ids.category} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldInput}>
            <option value="">Sem categoria</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.name}
              </option>
            ))}
          </select>
        </div>
        {update.isError && (
          <p role="alert" className="text-caption text-accent-ink">
            Não deu para salvar. Tente de novo.
          </p>
        )}
        <Button type="submit" variant="quiet" disabled={!changed || !title.trim() || update.isPending}>
          Salvar alterações
        </Button>
      </form>

      {confirming ? (
        <div className="flex flex-col gap-2" role="group" aria-label="Confirmar exclusão">
          <p className="text-body">Apagar as {s.totalCount} parcelas, inclusive as já pagas? As faturas mudam.</p>
          <Button onClick={() => remove.mutate(s.plan.id, { onSuccess: onDeleted })} disabled={remove.isPending}>
            Excluir parcelamento
          </Button>
          <Button variant="plain" onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
        </div>
      ) : (
        <Button variant="plain" onClick={() => setConfirming(true)}>
          Excluir parcelamento
        </Button>
      )}
    </div>
  )
}

const CREATE_ERRORS: Record<string, string> = {
  not_credit_card: 'Escolha um cartão de crédito.',
  unknown_category: 'Essa categoria não existe mais. Escolha outra.',
  installment_too_small: 'Cada parcela precisa de pelo menos 1 centavo. Diminua o número de parcelas.',
  amount_too_large: 'Valor grande demais. Confira os zeros.',
}

export function InstallmentForm({
  methods,
  categories,
  defaultCardId,
  onDone,
}: {
  methods: PaymentMethod[]
  categories: Category[]
  defaultCardId: string | null
  onDone: () => void
}) {
  const create = useCreateInstallmentPlan()
  const currentMonth = useCurrentMonth()
  const cards = methods.filter((p) => p.kind === 'credit' && !p.archivedAt)
  const [title, setTitle] = useState('')
  const [cardId, setCardId] = useState(cards.find((c) => c.id === defaultCardId)?.id ?? cards[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState('')
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<'total' | 'each'>('total')
  const [period, setPeriod] = useState<PeriodState>({ firstMonth: currentMonth, count: '', lastMonth: '' })
  const ids = { title: useId(), card: useId(), category: useId(), amount: useId(), first: useId(), count: useId(), last: useId(), preview: useId() }

  const preview = previewOf(amount, mode, period)
  const countInvalid = period.count.trim() !== '' && parseCount(period.count) === null
  const valid = title.trim() !== '' && cardId !== '' && preview !== null
  const errorCode = create.error && isApiError(create.error) ? create.error.code : null

  if (cards.length === 0) {
    return (
      <p className="pt-2 text-body text-ink-soft">
        Parcelamentos são só no cartão de crédito. Cadastre um cartão em Ajustes, com dia de fechamento e vencimento.
      </p>
    )
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || !preview) return
    create.mutate(
      {
        title: title.trim(),
        paymentMethodId: cardId,
        categoryId: categoryId || null,
        amountCents: mode === 'each' ? preview.eachCents : preview.totalCents,
        amountMode: mode,
        firstMonth: period.firstMonth,
        count: preview.count,
      },
      { onSuccess: onDone },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 pt-2">
      <div className="flex flex-col gap-2">
        <label htmlFor={ids.title} className={label}>
          Descrição
        </label>
        <input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Geladeira" className={fieldInput} />
      </div>

      <div className="grid grid-cols-1 gap-5 min-[400px]:grid-cols-2 min-[400px]:gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.card} className={label}>
            Cartão
          </label>
          <select id={ids.card} value={cardId} onChange={(e) => setCardId(e.target.value)} className={fieldInput}>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.category} className={label}>
            Categoria
          </label>
          <select id={ids.category} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldInput}>
            <option value="">Sem categoria</option>
            {categories
              .filter((c) => !c.archivedAt)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={ids.amount} className={label}>
          {mode === 'total' ? 'Valor total (R$)' : 'Valor de cada parcela (R$)'}
        </label>
        <input
          id={ids.amount}
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0,00"
          className={`${fieldInput} tabular-nums`}
        />
        <fieldset className="flex gap-2">
          <legend className="sr-only">O valor é</legend>
          {(
            [
              ['total', 'Total da compra'],
              ['each', 'Cada parcela'],
            ] as const
          ).map(([value, text]) => (
            <label
              key={value}
              className={`inline-flex min-h-9 cursor-pointer items-center rounded-pill px-3.5 text-body-strong has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-ink ${
                mode === value ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink'
              }`}
            >
              <input type="radio" name="amount-mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="sr-only" />
              {text}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={ids.first} className={label}>
          Mês da 1ª parcela
        </label>
        <input
          id={ids.first}
          type="month"
          value={period.firstMonth}
          onChange={(e) => setPeriod((p) => withFirstMonth(p, e.target.value))}
          className={fieldInput}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${label} mb-2`}>Nº de parcelas ou mês da última: preencha um, o outro se ajusta</legend>
        <div className="grid grid-cols-[96px_1fr] gap-3">
          <div className="flex flex-col gap-2">
            <label htmlFor={ids.count} className={label}>
              Parcelas
            </label>
            <input
              id={ids.count}
              inputMode="numeric"
              autoComplete="off"
              value={period.count}
              onChange={(e) => setPeriod((p) => withCount(p, e.target.value))}
              aria-invalid={countInvalid || undefined}
              aria-describedby={ids.preview}
              placeholder="12"
              className={`${fieldInput} tabular-nums`}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={ids.last} className={label}>
              Mês da última
            </label>
            <input
              id={ids.last}
              type="month"
              min={period.firstMonth || undefined}
              value={period.lastMonth}
              onChange={(e) => setPeriod((p) => withLastMonth(p, e.target.value))}
              aria-describedby={ids.preview}
              className={fieldInput}
            />
          </div>
        </div>
      </fieldset>

      <p id={ids.preview} aria-live="polite" className="min-h-6 text-body tabular-nums">
        {preview ? (
          <>
            {preview.count}x de {formatBRL(preview.eachCents)}
            {mode === 'each' && ` · total ${formatBRL(preview.totalCents)}`} · última em {shortMonth(preview.lastMonth)}
          </>
        ) : countInvalid ? (
          <span className="text-ink-soft">De 2 a 99 parcelas.</span>
        ) : (
          <span className="text-ink-soft">Preencha valor e parcelas para ver a prévia.</span>
        )}
      </p>
      <p className="-mt-3 text-caption text-ink-soft">Parcelas de faturas que já venceram entram como pagas.</p>

      {create.isError && (
        <p role="alert" className="text-caption text-accent-ink">
          {(errorCode && CREATE_ERRORS[errorCode]) ?? 'Não deu para salvar. Confira os campos e tente de novo.'}
        </p>
      )}
      <Button type="submit" disabled={!valid || create.isPending}>
        Salvar parcelamento
      </Button>
    </form>
  )
}
