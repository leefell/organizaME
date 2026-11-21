import type { Transition } from 'motion/react'
import { usePrefersReducedMotion } from '@/lib/useMediaQuery.ts'

/** Fichas, toggles, marcar como pago, toque em botão. */
export const snappy = { type: 'spring', stiffness: 520, damping: 38 } as const satisfies Transition
/** Sheet, troca de mês, abrir história. */
export const gentle = { type: 'spring', stiffness: 260, damping: 30 } as const satisfies Transition
/** Item novo voando do campo para a lista; botão de enviar ao toque. */
export const bouncy = { type: 'spring', stiffness: 480, damping: 22 } as const satisfies Transition
/** Substituto de toda mola com `prefers-reduced-motion: reduce`. */
export const fade = { type: 'tween', duration: 0.15, ease: 'easeOut' } as const satisfies Transition

export const springs = { snappy, gentle, bouncy } as const
export type SpringName = keyof typeof springs

/** Escala de toque em botão (com `snappy`). */
export const TAP_SCALE = 0.94

/** Devolve a mola pedida, ou o fade curto se o usuário pediu menos movimento. */
export function useSpring(name: SpringName): Transition {
  const reduce = usePrefersReducedMotion()
  return reduce ? fade : springs[name]
}
