import type { Cents, Kind } from '@shared/types.ts'
import { formatBRL } from '@/lib/format.ts'

type Size = 'body' | 'title' | 'heading' | 'figure'

const SIZES: Record<Size, string> = {
  body: 'text-body',
  title: 'text-title',
  heading: 'text-heading',
  // O "livres" de Hoje: 48 no celular, 64 no desktop.
  figure: 'text-figure lg:text-figure-lg',
}

export interface NumberDisplayProps {
  cents: Cents
  /** Com `kind`, mostra o sinal: despesa "−" em tinta, receita "+" no destaque e peso 600. */
  kind?: Kind
  /** Pendente ou projetado: tinta suave. */
  soft?: boolean
  size?: Size
  hideZeroCents?: boolean
  className?: string
}

/**
 * Valor em reais. Receita e despesa não usam verde/vermelho: o sinal e o peso
 * carregam o sentido (tokens.md, "Receita e despesa").
 */
export function NumberDisplay({ cents, kind, soft, size = 'body', hideZeroCents, className = '' }: NumberDisplayProps) {
  const text = formatBRL(Math.abs(cents), { hideZeroCents })
  const sign = kind === 'income' ? '+' : kind === 'expense' ? '−' : cents < 0 ? '−' : ''
  const tone = soft ? 'text-ink-soft' : kind === 'income' ? 'text-accent-ink font-semibold' : kind === 'expense' ? 'text-expense' : ''
  const label = `${kind === 'income' ? 'mais ' : sign === '−' ? 'menos ' : ''}${text}`
  return (
    <span className={`tabular-nums whitespace-nowrap ${SIZES[size]} ${tone} ${className}`}>
      <span aria-hidden="true">
        {sign}
        {text}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
