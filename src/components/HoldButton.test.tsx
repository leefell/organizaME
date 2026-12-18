import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HoldButton } from './HoldButton.tsx'

describe('HoldButton', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date', 'setTimeout'] })
  })
  afterEach(() => vi.useRealTimers())

  const setup = () => {
    const onConfirm = vi.fn()
    render(
      <HoldButton durationMs={3000} holdingLabel="Continue segurando…" onConfirm={onConfirm}>
        Segure para apagar tudo
      </HoldButton>,
    )
    return { onConfirm, button: screen.getByRole('button', { name: 'Segure para apagar tudo' }) }
  }

  it('um clique rápido não confirma', () => {
    const { onConfirm, button } = setup()
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 })
    act(() => void vi.advanceTimersByTime(300))
    fireEvent.pointerUp(button, { pointerId: 1 })
    fireEvent.click(button)
    act(() => void vi.advanceTimersByTime(5000))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('soltar antes do tempo cancela e zera', () => {
    const { onConfirm, button } = setup()
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 })
    act(() => void vi.advanceTimersByTime(2500))
    expect(screen.getByRole('button', { name: 'Continue segurando…' })).toBeInTheDocument()
    fireEvent.pointerUp(button, { pointerId: 1 })
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 })
    act(() => void vi.advanceTimersByTime(2500))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('segurar até o fim confirma uma vez só', () => {
    const { onConfirm, button } = setup()
    fireEvent.pointerDown(button, { button: 0, pointerId: 1 })
    act(() => void vi.advanceTimersByTime(3100))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    act(() => void vi.advanceTimersByTime(3100))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('pelo teclado: segurar Espaço confirma, soltar antes cancela', () => {
    const { onConfirm, button } = setup()
    fireEvent.keyDown(button, { key: ' ' })
    act(() => void vi.advanceTimersByTime(1000))
    fireEvent.keyUp(button, { key: ' ' })
    act(() => void vi.advanceTimersByTime(3000))
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.keyDown(button, { key: ' ' })
    fireEvent.keyDown(button, { key: ' ', repeat: true })
    act(() => void vi.advanceTimersByTime(3100))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
