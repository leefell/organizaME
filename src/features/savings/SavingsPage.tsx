import { AnimatePresence, motion } from 'motion/react'
import { useId, useState } from 'react'
import { parseAmount } from '@shared/money.ts'
import type { SavingsBox } from '@shared/types.ts'
import {
  useArchiveSavingsBox,
  useCreateSavingsBox,
  useSavings,
  useSetSavingsBalance,
  useUpdateSavingsBox,
} from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { formatBRL } from '@/lib/format.ts'
import { useSpring } from '@/motion/springs.ts'
import { SavingsChart } from './SavingsChart.tsx'

const brl = (c: number) => formatBRL(c, { hideZeroCents: true })
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const centsText = (c: number) => formatBRL(c).replace('R$ ', '')
const fieldInput =
  'min-h-11 w-full rounded-btn bg-surface-2 px-3 text-body text-ink outline-none placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-accent-ink'

/** Valor que muda com mola só quando o usuário salva (nada anima ao carregar). */
function SpringValue({ cents, className }: { cents: number; className: string }) {
  const spring = useSpring('snappy')
  return (
    <span className={`relative inline-block tabular-nums ${className}`}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={cents}
          className="inline-block"
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={spring}
        >
          {brl(cents)}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Caixinhas (F9): poupança informada à mão, fora do fluxo do mês. */
export function SavingsPage() {
  const savings = useSavings()
  const [balanceFor, setBalanceFor] = useState<SavingsBox | null>(null)
  const [editing, setEditing] = useState<SavingsBox | 'new' | null>(null)
  const data = savings.data
  const active = data?.boxes.filter((b) => !b.archivedAt) ?? []
  const archived = data?.boxes.filter((b) => b.archivedAt) ?? []

  return (
    <section aria-labelledby="caixinhas-titulo" className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-gutter pt-6 pb-16">
      <div>
        <h1 id="caixinhas-titulo" className="text-title text-ink-soft">
          Caixinhas
        </h1>
        {data ? (
          <>
            <p className="mt-1">
              <SpringValue cents={data.totalCents} className="text-figure lg:text-figure-lg" />
            </p>
            <p className="text-body text-ink-soft">guardado, fora do dinheiro do mês</p>
          </>
        ) : (
          <div className="h-24" aria-busy="true" aria-label="Carregando as caixinhas" />
        )}
      </div>

      {data && <SavingsChart history={data.history} />}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-title">Suas caixinhas</h2>
          <Button variant="plain" onClick={() => setEditing('new')}>
            Nova caixinha
          </Button>
        </div>
        {data && active.length === 0 && (
          <p className="text-body text-ink-soft">Nenhuma caixinha ainda. Crie uma para a reserva, uma viagem ou o que estiver juntando.</p>
        )}
        <ul>
          {active.map((b) => {
            const ratio = b.goalCents ? Math.min(1, b.balanceCents / b.goalCents) : null
            return (
              <li key={b.id} className="border-b border-line">
                <button type="button" onClick={() => setBalanceFor(b)} className="flex w-full flex-col gap-2 py-3 text-left">
                  <span className="flex items-baseline justify-between gap-4">
                    <span className="min-w-0">
                      <span className="block truncate text-body">
                        {b.emoji && <span aria-hidden="true">{b.emoji} </span>}
                        {b.name}
                      </span>
                      <span className="block text-caption text-ink-soft">
                        {b.updatedOn ? `atualizado em ${ddmm(b.updatedOn)}` : 'sem saldo ainda'}
                        {b.goalCents ? ` · meta ${brl(b.goalCents)}` : ''}
                      </span>
                    </span>
                    <SpringValue cents={b.balanceCents} className="shrink-0 text-body-strong" />
                  </span>
                  {ratio !== null && (
                    <span
                      className="block h-1.5 overflow-hidden rounded-pill bg-line"
                      role="meter"
                      aria-label={`Meta de ${b.name}`}
                      aria-valuemin={0}
                      aria-valuemax={b.goalCents!}
                      aria-valuenow={b.balanceCents}
                      aria-valuetext={`${Math.round(ratio * 100)}% da meta`}
                    >
                      <span className="block h-full rounded-pill bg-chart-in" style={{ width: `${ratio * 100}%` }} />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
        {archived.length > 0 && <ArchivedList boxes={archived} />}
      </div>

      <Sheet open={balanceFor !== null} onClose={() => setBalanceFor(null)} title={balanceFor ? `${balanceFor.emoji} ${balanceFor.name}`.trim() : 'Caixinha'}>
        {balanceFor && (
          <BalanceForm
            key={balanceFor.id}
            box={balanceFor}
            onDone={() => setBalanceFor(null)}
            onEdit={() => {
              setEditing(balanceFor)
              setBalanceFor(null)
            }}
          />
        )}
      </Sheet>
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nova caixinha' : 'Editar caixinha'}>
        {editing !== null && <BoxForm key={editing === 'new' ? 'new' : editing.id} box={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </section>
  )
}

function BalanceForm({ box, onDone, onEdit }: { box: SavingsBox; onDone: () => void; onEdit: () => void }) {
  const set = useSetSavingsBalance()
  const [value, setValue] = useState(centsText(box.balanceCents))
  const id = useId()
  const cents = value.trim() === '' ? null : value.trim() === '0' ? 0 : parseAmount(value)
  const valid = cents !== null && cents >= 0
  return (
    <form
      className="flex flex-col gap-5 pt-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        set.mutate({ id: box.id, balanceCents: cents! })
        onDone()
      }}
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-caption text-ink-soft">
          Quanto tem hoje? (R$)
        </label>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          aria-invalid={!valid || undefined}
          className={`${fieldInput} text-title tabular-nums`}
        />
        <p className="text-caption text-ink-soft">
          {box.updatedOn ? `Último saldo: ${brl(box.balanceCents)} em ${ddmm(box.updatedOn)}.` : 'Primeiro saldo desta caixinha.'} Atualizar de novo hoje
          substitui o de hoje.
        </p>
      </div>
      <Button type="submit" disabled={!valid}>
        Salvar saldo
      </Button>
      <Button variant="plain" onClick={onEdit}>
        Editar caixinha
      </Button>
    </form>
  )
}

function BoxForm({ box, onDone }: { box: SavingsBox | null; onDone: () => void }) {
  const create = useCreateSavingsBox()
  const update = useUpdateSavingsBox()
  const archive = useArchiveSavingsBox()
  const [name, setName] = useState(box?.name ?? '')
  const [emoji, setEmoji] = useState(box?.emoji ?? '')
  const [goal, setGoal] = useState(box?.goalCents ? centsText(box.goalCents) : '')
  const ids = { name: useId(), emoji: useId(), goal: useId() }
  const goalCents = goal.trim() === '' ? null : parseAmount(goal)
  const valid = name.trim() !== '' && (goal.trim() === '' || (goalCents !== null && goalCents > 0))
  const error = create.error ?? update.error

  function save() {
    const body = { name: name.trim(), emoji: emoji.trim(), goalCents }
    if (box) update.mutate({ id: box.id, ...body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col gap-5 pt-2">
      <div className="grid grid-cols-[1fr_88px] gap-3">
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.name} className="text-caption text-ink-soft">
            Nome
          </label>
          <input id={ids.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Reserva" className={fieldInput} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.emoji} className="text-caption text-ink-soft">
            Emoji
          </label>
          <input id={ids.emoji} value={emoji} onChange={(e) => setEmoji(e.target.value)} className={fieldInput} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={ids.goal} className="text-caption text-ink-soft">
          Meta (R$, opcional)
        </label>
        <input id={ids.goal} inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} className={fieldInput} />
      </div>
      {error && (
        <p role="alert" className="text-caption text-accent-ink">
          Não deu para salvar. Confira os campos e tente de novo.
        </p>
      )}
      <Button onClick={save} disabled={!valid || create.isPending || update.isPending}>
        Salvar
      </Button>
      {box && (
        <Button variant="plain" onClick={() => archive.mutate(box.id, { onSuccess: onDone })}>
          Arquivar caixinha (sai do total)
        </Button>
      )}
    </div>
  )
}

function ArchivedList({ boxes }: { boxes: SavingsBox[] }) {
  const update = useUpdateSavingsBox()
  return (
    <details className="mt-4">
      <summary className="min-h-11 cursor-pointer py-2 text-body text-ink-soft">Arquivadas ({boxes.length})</summary>
      <ul>
        {boxes.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-4 border-b border-line py-2">
            <span className="text-body text-ink-soft">
              {b.emoji} {b.name}
            </span>
            <Button variant="plain" onClick={() => update.mutate({ id: b.id, archived: false })}>
              Desarquivar
            </Button>
          </li>
        ))}
      </ul>
    </details>
  )
}
