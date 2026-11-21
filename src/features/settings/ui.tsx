import { useId, type ReactNode } from 'react'
import { fieldInput } from './ui-utils.ts'


/** Seção de Ajustes: título e conteúdo, sem caixa. */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <div className="flex items-center justify-between gap-4">
        <h2 id={id} className="text-title">
          {title}
        </h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

/** Linha de lista tocável (abre a edição). */
export function ItemRow({ title, meta, right, onClick }: { title: string; meta?: string; right?: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <span className="min-w-0 text-left">
        <span className="block truncate text-body">{title}</span>
        {meta && <span className="block text-caption text-ink-soft">{meta}</span>}
      </span>
      {right && <span className="shrink-0 text-body tabular-nums">{right}</span>}
    </>
  )
  return (
    <li className="border-b border-line">
      {onClick ? (
        <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center justify-between gap-4 py-3">
          {body}
        </button>
      ) : (
        <div className="flex min-h-11 items-center justify-between gap-4 py-3">{body}</div>
      )}
    </li>
  )
}

export function TextField({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  placeholder,
  hint,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  inputMode?: 'decimal' | 'numeric' | 'text'
  placeholder?: string
  hint?: string
}) {
  const id = useId()
  const hintId = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-caption text-ink-soft">
        {label}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        placeholder={placeholder}
        aria-describedby={hint ? hintId : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={fieldInput}
      />
      {hint && (
        <p id={hintId} className="text-caption text-ink-soft">
          {hint}
        </p>
      )}
    </div>
  )
}

export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-caption text-ink-soft">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={fieldInput}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <p role="alert" className="text-caption text-accent-ink">
      Não deu para salvar. Confira os campos e tente de novo.
    </p>
  )
}

