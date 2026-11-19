import { monthName } from '@shared/dates.ts'
import type { MonthView } from '@shared/types.ts'
import { NumberDisplay } from '@/components/NumberDisplay.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { formatBRL } from '@/lib/format.ts'

function Line({ label, cents, kind, strong }: { label: string; cents: number; kind?: 'income' | 'expense'; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-3 ${strong ? 'text-body-strong' : 'border-b border-line'}`}>
      <dt className={strong ? '' : 'text-body'}>{label}</dt>
      <dd>
        <NumberDisplay cents={cents} kind={kind} size={strong ? 'title' : 'body'} />
      </dd>
    </div>
  )
}

/** Explicação do "livres" (spec 5.1): competência, crédito no mês da compra, sem saldo herdado. */
export function FreeExplanation({ view, open, onClose }: { view: MonthView; open: boolean; onClose: () => void }) {
  const { totals } = view
  const pending = view.transactions.filter((t) => t.status === 'pending' || t.projected)
  const pendingIn = pending.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountCents, 0)
  const pendingOut = pending.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountCents, 0)
  const name = monthName(view.month)

  return (
    <Sheet open={open} onClose={onClose} title={`Como chegamos em ${formatBRL(totals.freeCents, { hideZeroCents: true })}`}>
      <dl className="mt-2">
        <Line label="Entrou no mês" cents={totals.incomeCents} kind="income" />
        <Line label="Saiu no mês" cents={totals.expenseCents} kind="expense" />
        <Line label="Livres" cents={totals.freeCents} strong />
      </dl>
      <div className="mt-4 flex flex-col gap-3 text-body text-ink-soft">
        <p>
          Conta tudo de {name} pela data: o que já foi pago e o que ainda vai cair
          {pendingIn + pendingOut > 0 && (
            <>
              {' '}
              (previsto: {pendingIn > 0 && <>+{formatBRL(pendingIn)} </>}
              {pendingOut > 0 && <>−{formatBRL(pendingOut)}</>})
            </>
          )}
          , inclusive salário, contas fixas e assinaturas.
        </p>
        <p>Compras no crédito contam no mês em que foram feitas. A fatura não entra de novo: ela só junta essas compras.</p>
        <p>Cada mês começa do zero, sem saldo do mês anterior.</p>
      </div>
    </Sheet>
  )
}
