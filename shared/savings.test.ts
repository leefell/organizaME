import { describe, expect, it } from 'vitest'
import { computeSavingsOverview, type SavingsBoxRecord } from './savings.ts'

const box = (id: string, sort: number, archivedAt: string | null = null): SavingsBoxRecord => ({ id, name: id, emoji: '', goalCents: null, sort, archivedAt })

describe('computeSavingsOverview', () => {
  const boxes = [box('viagem', 1), box('reserva', 0), box('velha', 2, '2026-10-01T00:00:00Z')]
  const snapshots = [
    { boxId: 'reserva', balanceCents: 100000, recordedOn: '2026-11-01' },
    { boxId: 'reserva', balanceCents: 150000, recordedOn: '2026-11-10' },
    { boxId: 'viagem', balanceCents: 20000, recordedOn: '2026-11-05' },
    { boxId: 'velha', balanceCents: 999900, recordedOn: '2026-11-05' },
  ]

  it('total soma o último saldo de cada caixinha; arquivada sai do total', () => {
    const o = computeSavingsOverview(boxes, snapshots)
    expect(o.totalCents).toBe(170000)
    expect(o.boxes.map((b) => [b.id, b.balanceCents, b.updatedOn])).toEqual([
      ['reserva', 150000, '2026-11-10'],
      ['viagem', 20000, '2026-11-05'],
      ['velha', 999900, '2026-11-05'],
    ])
  })

  it('history carrega o último saldo de cada caixinha em cada dia com atualização', () => {
    expect(computeSavingsOverview(boxes, snapshots).history).toEqual([
      { date: '2026-11-01', totalCents: 100000 },
      { date: '2026-11-05', totalCents: 120000 },
      { date: '2026-11-10', totalCents: 170000 },
    ])
  })

  it('caixinha sem saldo: 0 e updatedOn null', () => {
    const o = computeSavingsOverview([box('nova', 0)], [])
    expect(o).toEqual({ totalCents: 0, history: [], boxes: [expect.objectContaining({ id: 'nova', balanceCents: 0, updatedOn: null })] })
  })
})
