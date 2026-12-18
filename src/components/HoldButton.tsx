import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface HoldButtonProps {
  /** Texto em repouso (ex.: "Segure para apagar tudo"). */
  children: ReactNode
  /** Texto enquanto segura. */
  holdingLabel?: ReactNode
  /** Quanto tempo segurar até confirmar (ms). */
  durationMs?: number
  disabled?: boolean
  /** id do texto que explica a ação. */
  describedBy?: string
  onConfirm: () => void
}

/**
 * Botão de ação perigosa: só confirma depois de segurado por `durationMs`.
 * Soltar antes cancela. Funciona com toque, mouse e teclado (segurar Espaço ou Enter).
 * O preenchimento cresce da esquerda; o texto por cima troca de cor junto (duas camadas recortadas).
 */
export function HoldButton({ children, holdingLabel, durationMs = 3000, disabled, describedBy, onConfirm }: HoldButtonProps) {
  const [progress, setProgress] = useState(0)
  const [holding, setHolding] = useState(false)
  const frame = useRef<number | null>(null)
  const startedAt = useRef(0)
  const confirm = useRef(onConfirm)
  useEffect(() => {
    confirm.current = onConfirm
  }, [onConfirm])

  function stop() {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    setHolding(false)
    setProgress(0)
  }

  function start() {
    if (disabled || frame.current !== null) return
    startedAt.current = performance.now()
    setHolding(true)
    const tick = (t: number) => {
      const p = Math.min(1, (t - startedAt.current) / durationMs)
      setProgress(p)
      if (p >= 1) {
        frame.current = null
        setHolding(false)
        setProgress(0)
        confirm.current()
        return
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
  }, [])

  const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter'
  const label = holding && holdingLabel ? holdingLabel : children
  const clip = `inset(0 ${(1 - progress) * 100}% 0 0)`
  const face = 'flex min-h-11 items-center justify-center gap-2 px-4 text-body-strong'

  return (
    <button
      type="button"
      disabled={disabled}
      aria-describedby={describedBy}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.currentTarget.setPointerCapture?.(e.pointerId)
        start()
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (!isHoldKey(e)) return
        e.preventDefault()
        if (!e.repeat) start()
      }}
      onKeyUp={(e) => {
        if (!isHoldKey(e)) return
        e.preventDefault()
        stop()
      }}
      className="relative inline-grid touch-none overflow-hidden rounded-btn bg-surface-2 text-ink select-none disabled:opacity-50 [-webkit-touch-callout:none]"
    >
      <span className={`${face} col-start-1 row-start-1`}>{label}</span>
      <span aria-hidden className={`${face} col-start-1 row-start-1 bg-accent text-on-accent`} style={{ clipPath: clip }}>
        {label}
      </span>
    </button>
  )
}
