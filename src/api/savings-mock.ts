import type { ISODate } from '@shared/types.ts'
import { ApiError } from './client.ts'
import type { SavingsBalanceBody, SavingsBox, SavingsBoxCreate, SavingsBoxUpdate, SavingsOverview } from './savings-types.ts'

/**
 * Caixinhas no adaptador mock: mesmas regras da A10. O total soma o último
 * saldo de cada caixinha ativa; o histórico tem um ponto por dia com
 * atualização, carregando o último saldo de cada uma; o mesmo dia substitui.
 */
interface BoxRow {
  id: string
  name: string
  emoji: string
  goalCents: number | null
  archivedAt: string | null
  sort: number
}
interface Snapshot {
  boxId: string
  balanceCents: number
  recordedOn: ISODate
}

const SEED_BOXES: BoxRow[] = [
  { id: 'box-reserva', name: 'Reserva de emergência', emoji: '🛟', goalCents: 1500000, archivedAt: null, sort: 1 },
  { id: 'box-viagem', name: 'Viagem pro Nordeste', emoji: '✈️', goalCents: 600000, archivedAt: null, sort: 2 },
  { id: 'box-notebook', name: 'Notebook novo', emoji: '💻', goalCents: null, archivedAt: null, sort: 3 },
]

const SEED_SNAPSHOTS: Snapshot[] = [
  { boxId: 'box-reserva', balanceCents: 820000, recordedOn: '2026-08-05' },
  { boxId: 'box-viagem', balanceCents: 90000, recordedOn: '2026-08-05' },
  { boxId: 'box-reserva', balanceCents: 905000, recordedOn: '2026-09-05' },
  { boxId: 'box-viagem', balanceCents: 160000, recordedOn: '2026-09-06' },
  { boxId: 'box-notebook', balanceCents: 50000, recordedOn: '2026-09-20' },
  { boxId: 'box-reserva', balanceCents: 980000, recordedOn: '2026-10-05' },
  { boxId: 'box-viagem', balanceCents: 230000, recordedOn: '2026-10-07' },
  { boxId: 'box-notebook', balanceCents: 120000, recordedOn: '2026-10-21' },
  { boxId: 'box-reserva', balanceCents: 1052000, recordedOn: '2026-11-05' },
  { boxId: 'box-viagem', balanceCents: 285000, recordedOn: '2026-11-08' },
  { boxId: 'box-notebook', balanceCents: 165000, recordedOn: '2026-11-17' },
]

export function createSavingsStore(today: () => ISODate, nowIso: () => string) {
  let boxes = structuredClone(SEED_BOXES)
  let snaps = structuredClone(SEED_SNAPSHOTS)
  let seq = 0

  const latest = (boxId: string, upTo?: ISODate) =>
    snaps
      .filter((s) => s.boxId === boxId && (!upTo || s.recordedOn <= upTo))
      .sort((a, b) => a.recordedOn.localeCompare(b.recordedOn))
      .at(-1)

  function toBox(b: BoxRow): SavingsBox {
    const last = latest(b.id)
    return {
      id: b.id,
      name: b.name,
      emoji: b.emoji,
      goalCents: b.goalCents,
      balanceCents: last?.balanceCents ?? 0,
      updatedOn: last?.recordedOn ?? null,
      archivedAt: b.archivedAt,
    }
  }

  function find(id: string) {
    const b = boxes.find((x) => x.id === id)
    if (!b) throw new ApiError(404, 'not_found')
    return b
  }

  function overview(): SavingsOverview {
    const active = boxes.filter((b) => !b.archivedAt)
    const sorted = [...boxes].sort((a, b) => a.sort - b.sort)
    const dates = [...new Set(snaps.filter((s) => active.some((b) => b.id === s.boxId)).map((s) => s.recordedOn))].sort()
    return {
      totalCents: active.reduce((sum, b) => sum + (latest(b.id)?.balanceCents ?? 0), 0),
      boxes: sorted.map(toBox),
      history: dates.map((date) => ({ date, totalCents: active.reduce((sum, b) => sum + (latest(b.id, date)?.balanceCents ?? 0), 0) })),
    }
  }

  return {
    overview,
    create(body: SavingsBoxCreate): SavingsBox {
      if (!body.name?.trim()) throw new ApiError(400, 'invalid_body')
      const row: BoxRow = {
        id: `box-m${++seq}`,
        name: body.name.trim(),
        emoji: body.emoji ?? '',
        goalCents: body.goalCents ?? null,
        archivedAt: null,
        sort: Math.max(0, ...boxes.map((b) => b.sort)) + 1,
      }
      boxes.push(row)
      return toBox(row)
    },
    update(id: string, { archived, ...body }: SavingsBoxUpdate): SavingsBox {
      const b = find(id)
      Object.assign(b, body)
      if (archived !== undefined) b.archivedAt = archived ? nowIso() : null
      return toBox(b)
    },
    archive(id: string) {
      find(id).archivedAt = nowIso()
    },
    setBalance(id: string, { balanceCents, recordedOn }: SavingsBalanceBody): SavingsBox {
      const b = find(id)
      if (!Number.isInteger(balanceCents) || balanceCents < 0) throw new ApiError(400, 'invalid_body')
      const day = recordedOn ?? today()
      snaps = snaps.filter((s) => !(s.boxId === id && s.recordedOn === day))
      snaps.push({ boxId: id, balanceCents, recordedOn: day })
      return toBox(b)
    },
    clear() {
      boxes = []
      snaps = []
    },
    reset() {
      boxes = structuredClone(SEED_BOXES)
      snaps = structuredClone(SEED_SNAPSHOTS)
    },
  }
}
