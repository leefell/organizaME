import type { Cents, ISODate, SavingsBox, SavingsOverview } from './types.ts'

export interface SavingsBoxRecord {
  id: string
  name: string
  emoji: string
  goalCents: Cents | null
  sort: number
  archivedAt: string | null
}
export interface SavingsSnapshotRecord {
  boxId: string
  balanceCents: Cents
  recordedOn: ISODate
}

/**
 * Panorama das caixinhas (puro; usado no servidor e no mock): saldo atual = último registro de cada
 * caixinha; total e histórico só com as ativas. O histórico tem um ponto por dia com atualização,
 * carregando o último saldo conhecido de cada caixinha até aquele dia.
 */
export function computeSavingsOverview(boxes: SavingsBoxRecord[], snapshots: SavingsSnapshotRecord[]): SavingsOverview {
  const sorted = [...snapshots].sort((a, b) => a.recordedOn.localeCompare(b.recordedOn))
  const latest = new Map<string, SavingsSnapshotRecord>()
  for (const s of sorted) latest.set(s.boxId, s)

  const ordered = [...boxes].sort((a, b) => Number(a.archivedAt !== null) - Number(b.archivedAt !== null) || a.sort - b.sort)
  const out: SavingsBox[] = ordered.map((b) => ({
    id: b.id,
    name: b.name,
    emoji: b.emoji,
    goalCents: b.goalCents,
    balanceCents: latest.get(b.id)?.balanceCents ?? 0,
    updatedOn: latest.get(b.id)?.recordedOn ?? null,
    archivedAt: b.archivedAt,
  }))

  const active = new Set(boxes.filter((b) => b.archivedAt === null).map((b) => b.id))
  const running = new Map<string, Cents>()
  const history: SavingsOverview['history'] = []
  for (const s of sorted) {
    if (!active.has(s.boxId)) continue
    running.set(s.boxId, s.balanceCents)
    const totalCents = [...running.values()].reduce((a, v) => a + v, 0)
    if (history.at(-1)?.date === s.recordedOn) history.at(-1)!.totalCents = totalCents
    else history.push({ date: s.recordedOn, totalCents })
  }

  return {
    totalCents: out.filter((b) => b.archivedAt === null).reduce((a, b) => a + b.balanceCents, 0),
    boxes: out,
    history,
  }
}
