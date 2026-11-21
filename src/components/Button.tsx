import { motion, type HTMLMotionProps } from 'motion/react'
import { TAP_SCALE, useSpring } from '@/motion/springs.ts'

type Variant = 'primary' | 'quiet' | 'plain'

const VARIANTS: Record<Variant, string> = {
  // Ação principal da tela: preenchida com o destaque do tema.
  primary: 'bg-accent text-on-accent',
  // Ação secundária: superfície, sem borda.
  quiet: 'bg-surface-2 text-ink',
  // Ação de texto (Desfazer, Cancelar): só a tinta de link.
  plain: 'bg-transparent text-accent-ink px-2',
}

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant
  children?: React.ReactNode
}

export function Button({ variant = 'primary', className = '', type = 'button', disabled, ...rest }: ButtonProps) {
  const transition = useSpring('snappy')
  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: TAP_SCALE }}
      transition={transition}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-btn px-4 text-body-strong disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...rest}
    />
  )
}
