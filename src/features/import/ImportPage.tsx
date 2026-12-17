import { useId, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { addMonthsToKey, monthKeyOf } from '@shared/dates.ts'
import { FLAG_LABEL, isCardSource, readCsv, readPdfLines, SOURCE_LABEL, type ImportRead, type ImportRow } from '@shared/import/index.ts'
import { normalize } from '@shared/parser/index.ts'
import { scoreCategories } from '@shared/parser/category.ts'
import { statementFor } from '@shared/statement.ts'
import type { ParserContext, PaymentMethod } from '@shared/types.ts'
import { isApiError } from '@/api/client.ts'
import { useImportTransactions, useParserContext } from '@/api/queries.ts'
import { Button } from '@/components/Button.tsx'
import { formatBRL, monthName } from '@/lib/format.ts'

const fieldInput =
  'min-h-11 w-full rounded-btn bg-surface-2 px-3 text-body text-ink outline-none placeholder:text-ink-soft focus-visible:outline-2 focus-visible:outline-accent-ink'
const label = 'text-caption text-ink-soft'

/**
 * Importar fatura ou extrato do Nubank. O arquivo é lido aqui no navegador (CSV ou PDF); a prévia
 * mostra cada lançamento com a categoria sugerida, e só os marcados vão para a API.
 */
export function ImportPage() {
  const ctx = useParserContext()
  const [file, setFile] = useState<{ name: string; read: ImportRead } | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const inputId = useId()

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setReadError(null)
    setReading(true)
    try {
      setFile({ name: f.name, read: await readFile(f) })
    } catch (err) {
      console.error('[importar] falha ao ler o arquivo', err instanceof Error ? err.name : 'erro')
      setFile(null)
      setReadError('Não consegui ler este arquivo. Use o CSV ou o PDF da fatura do Nubank, ou o CSV do extrato da conta.')
    } finally {
      setReading(false)
    }
  }

  return (
    <section aria-labelledby="importar-titulo" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-gutter pt-6 pb-16">
      <div className="flex flex-col gap-2">
        <h1 id="importar-titulo" className="text-heading">
          Importar do Nubank
        </h1>
        <p className="text-body text-ink-soft">
          Fatura do cartão (CSV ou PDF) ou extrato da conta (CSV). O arquivo é lido aqui no aparelho e só os lançamentos que você marcar vão para o
          organizaME. Importar o mesmo arquivo de novo não duplica nada.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={inputId} className="inline-flex min-h-11 cursor-pointer items-center rounded-btn bg-accent px-4 text-body-strong text-on-accent">
          {file ? 'Escolher outro arquivo' : 'Escolher arquivo'}
        </label>
        <input id={inputId} type="file" accept=".csv,.pdf,text/csv,application/pdf" className="sr-only" onChange={(e) => void onFile(e)} />
        {file && <span className="text-body text-ink-soft">{file.name}</span>}
        {reading && <span className="text-body text-ink-soft">Lendo…</span>}
      </div>
      {readError && (
        <p role="alert" className="text-body">
          {readError}
        </p>
      )}

      {file && ctx.data && <Review key={file.name + file.read.rows.length} read={file.read} ctx={ctx.data} />}
    </section>
  )
}

async function readFile(f: File): Promise<ImportRead> {
  const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
  if (isPdf) {
    const { readPdfFileLines } = await import('./pdf-browser.ts')
    return readPdfLines(await readPdfFileLines(new Uint8Array(await f.arrayBuffer())))
  }
  return readCsv(f.name, await f.text())
}

/** Forma de pagamento sugerida: a que tem "nubank"/"nu" no nome ou apelido, do tipo certo; senão o padrão. */
function suggestMethod(methods: PaymentMethod[], card: boolean, ctx: ParserContext): string {
  const fits = methods.filter((m) => m.archivedAt === null && (card ? m.kind === 'credit' : m.kind !== 'credit'))
  const isNu = (m: PaymentMethod) => [m.name, ...m.aliases].some((n) => /\b(nubank|nu|roxinho)\b/.test(normalize(n)))
  const fallback = card ? ctx.defaults.creditCardId : ctx.defaults.paymentMethodId
  return (fits.find(isNu) ?? fits.find((m) => m.id === fallback) ?? fits[0])?.id ?? ''
}

function Review({ read, ctx }: { read: ImportRead; ctx: ParserContext }) {
  const card = isCardSource(read.source)
  const importMut = useImportTransactions()
  const methods = ctx.paymentMethods.filter((m) => m.archivedAt === null)
  const categories = ctx.categories.filter((c) => c.archivedAt === null)
  const [methodId, setMethodId] = useState(() => suggestMethod(methods, card, ctx))
  const method = methods.find((m) => m.id === methodId) ?? null
  const [statementMonth, setStatementMonth] = useState<string>(() => read.statementMonth ?? guessStatement(read.rows, method) ?? '')
  const [selected, setSelected] = useState(() => new Set(read.rows.filter((r) => r.selected).map((r) => r.key)))
  const [cats, setCats] = useState<Record<string, string>>(() =>
    Object.fromEntries(read.rows.map((r) => [r.key, r.kind === 'expense' ? (scoreCategories(r.title, categories, ctx.memory).categoryId ?? '') : ''])),
  )
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null)

  const chosen = read.rows.filter((r) => r.importable && selected.has(r.key))
  const totals = {
    expense: chosen.filter((r) => r.kind === 'expense').reduce((s, r) => s + r.amountCents, 0),
    income: chosen.filter((r) => r.kind === 'income').reduce((s, r) => s + r.amountCents, 0),
  }
  const methodOptions = methods.filter((m) => (card ? m.kind === 'credit' : m.kind !== 'credit'))
  const blocked = !methodId || (card && !statementMonth) || chosen.length === 0

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function submit() {
    setResult(null)
    importMut.mutate(
      {
        paymentMethodId: methodId || null,
        statementMonth: card ? statementMonth : null,
        items: chosen.map((r) => ({
          clientId: r.key,
          title: r.title,
          amountCents: r.amountCents,
          kind: r.kind,
          date: r.date,
          categoryId: cats[r.key] || null,
          adjustment: r.adjustment,
        })),
      },
      { onSuccess: setResult },
    )
  }

  if (card && methodOptions.length === 0) {
    return (
      <p className="text-body">
        Para importar a fatura, cadastre o cartão Nubank em <Link to="/ajustes" className="text-accent-ink underline">Ajustes</Link> (tipo crédito, com dia de
        fechamento e de vencimento).
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-title">{SOURCE_LABEL[read.source]}</h2>
        <p className="text-body text-ink-soft">
          {read.rows.length} {read.rows.length === 1 ? 'lançamento lido' : 'lançamentos lidos'}
          {read.errors.length > 0 && `, ${read.errors.length} com problema`}
        </p>
      </div>

      {read.errors.length > 0 && (
        <details className="text-body">
          <summary className="min-h-11 cursor-pointer py-2 text-ink-soft">Linhas que não deu para ler ({read.errors.length})</summary>
          <ul className="flex flex-col gap-1 pl-4">
            {read.errors.map((e, i) => (
              <li key={i}>{e.sourceLine > 0 ? `Linha ${e.sourceLine}: ${e.reason}` : e.reason}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={card ? 'Cartão' : 'Conta (forma de pagamento)'}>
          {(id) => (
            <select id={id} value={methodId} onChange={(e) => setMethodId(e.target.value)} className={fieldInput}>
              {!methodId && <option value="">Escolha…</option>}
              {methodOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        {card && (
          <Field label="Fatura de (mês do vencimento)">
            {(id) => (
              <select id={id} value={statementMonth} onChange={(e) => setStatementMonth(e.target.value)} className={fieldInput}>
                {!statementMonth && <option value="">Escolha…</option>}
                {monthOptions(statementMonth || monthKeyOf(ctx.today)).map((m) => (
                  <option key={m} value={m}>
                    {monthName(m, -1)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
      </div>

      <ul className="flex flex-col">
        {read.rows.map((r) => (
          <RowItem
            key={r.key}
            row={r}
            checked={r.importable && selected.has(r.key)}
            onToggle={() => toggle(r.key)}
            categoryId={cats[r.key] ?? ''}
            onCategory={(v) => setCats((c) => ({ ...c, [r.key]: v }))}
            categories={categories}
          />
        ))}
      </ul>

      <div className="sticky bottom-0 flex flex-col gap-3 bg-bg py-4">
        <p className="text-body tabular-nums">
          {chosen.length} {chosen.length === 1 ? 'marcado' : 'marcados'} · gastos {formatBRL(totals.expense)}
          {totals.income > 0 && ` · ${card ? 'créditos' : 'entradas'} ${formatBRL(totals.income)}`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={submit} disabled={blocked || importMut.isPending}>
            {importMut.isPending ? 'Importando…' : `Importar ${chosen.length} ${chosen.length === 1 ? 'lançamento' : 'lançamentos'}`}
          </Button>
          {card && statementMonth && <span className="text-caption text-ink-soft">Tudo entra na fatura de {monthName(statementMonth)}.</span>}
        </div>
        {result && (
          <p role="status" className="text-body">
            {result.created === 0
              ? 'Nada novo: esses lançamentos já estavam no organizaME.'
              : `${result.created} ${result.created === 1 ? 'lançamento importado' : 'lançamentos importados'}${result.skipped ? `, ${result.skipped} já estavam no organizaME` : ''}.`}{' '}
            <Link to={`/mes/${monthKeyOf(chosen[0]?.date ?? read.rows[0]!.date)}`} className="text-accent-ink underline">
              Ver o mês
            </Link>
          </p>
        )}
        {importMut.isError && (
          <p role="alert" className="text-body">
            {isApiError(importMut.error) ? `Não deu para importar (${importMut.error.code}).` : 'Não deu para importar. Tente de novo.'}
          </p>
        )}
      </div>
    </div>
  )
}

function RowItem({
  row,
  checked,
  onToggle,
  categoryId,
  onCategory,
  categories,
}: {
  row: ImportRow
  checked: boolean
  onToggle: () => void
  categoryId: string
  onCategory: (v: string) => void
  categories: ParserContext['categories']
}) {
  const id = useId()
  const [, m, d] = row.date.split('-')
  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line py-3 ${row.importable ? '' : 'opacity-60'}`}>
      <input id={id} type="checkbox" checked={checked} disabled={!row.importable} onChange={onToggle} className="size-5 shrink-0 accent-accent" />
      <label htmlFor={id} className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body">{row.title}</span>
        <span className="text-caption text-ink-soft">
          {d}/{m}
          {row.cardLast4 && ` · final ${row.cardLast4}`}
          {row.flag && ` · ${FLAG_LABEL[row.flag]}`}
          {row.adjustment && ' · reduz a fatura'}
          {!row.importable && ' · não entra'}
        </span>
      </label>
      <span className={`shrink-0 text-body tabular-nums ${row.kind === 'income' ? 'text-accent-ink' : ''}`}>
        {row.kind === 'income' ? '+' : ''}
        {formatBRL(row.amountCents)}
      </span>
      {row.importable && row.kind === 'expense' && (
        <select
          aria-label={`Categoria de ${row.title}`}
          value={categoryId}
          onChange={(e) => onCategory(e.target.value)}
          className="min-h-9 w-full rounded-btn bg-surface-2 px-2 text-caption text-ink sm:w-44"
        >
          <option value="">Sem categoria</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji ? `${c.emoji} ` : ''}
              {c.name}
            </option>
          ))}
        </select>
      )}
    </li>
  )
}

function Field({ label: text, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      {children(id)}
    </div>
  )
}

/** Meses em volta do sugerido (6 antes, 3 depois), para o seletor da fatura. */
function monthOptions(center: string): string[] {
  return Array.from({ length: 10 }, (_, i) => addMonthsToKey(center, i - 6))
}

/** Sem data no nome do arquivo: a fatura da compra mais recente, pelo fechamento do cartão. */
function guessStatement(rows: ImportRow[], method: PaymentMethod | null): string | null {
  if (rows.length === 0) return null
  const last = rows.reduce((a, r) => (r.date > a ? r.date : a), rows[0]!.date)
  if (method?.kind === 'credit' && method.closingDay && method.dueDay) return statementFor(last, method.closingDay, method.dueDay).month
  return null
}
