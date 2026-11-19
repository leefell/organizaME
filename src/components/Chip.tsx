import { motion, type HTMLMotionProps } from 'motion/react'
import { TAP_SCALE, useSpring } from '@/motion/springs.ts'

export interface ChipProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  /** Marcada (sugestão escolhida, filtro ativo). Vira aria-pressed. */
  selected?: boolean
  /** Ficha "fraca": valor deduzido, ainda não confirmado (ex.: forma padrão). */
  muted?: boolean
  children?: React.ReactNode
}

/**
 * Ficha em pílula. Usada na prévia do lançamento (valor, categoria, data,
 * forma) e nas sugestões de categoria. Sempre um botão: tocar edita ou escolhe.
 * Visual de 36 px, área de toque de 44 px (o ::before estende 4 px acima e abaixo).
 */
export function Chip({ selected, muted, className = '', type = 'button', ...rest }: ChipProps) {
  const transition = useSpring('snappy')
  const tone = selected ? 'bg-accent text-on-accent' : muted ? 'bg-surface-2 text-ink-soft' : 'bg-surface-2 text-ink'
  return (
    <motion.button
      type={type}
      aria-pressed={selected === undefined ? undefined : selected}
      whileTap={{ scale: TAP_SCALE }}
      transition={transition}
      className={`relative inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-pill px-3.5 text-body-strong whitespace-nowrap before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] ${tone} ${className}`}
      {...rest}
    />
  )
}
