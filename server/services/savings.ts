import { computeSavingsOverview } from '../../shared/savings.ts'
import type { SavingsOverview } from '../../shared/types.ts'
import { savingsBoxes, savingsSnapshots } from '../db/schema.ts'
import type { Db } from '../db/types.ts'

/** Caixinhas com o último saldo de cada uma e o histórico do total. */
export async function savingsOverview(db: Db): Promise<SavingsOverview> {
  const [boxes, snapshots] = await Promise.all([db.select().from(savingsBoxes), db.select().from(savingsSnapshots)])
  return computeSavingsOverview(
    boxes.map((b) => ({ ...b, archivedAt: b.archivedAt ? b.archivedAt.toISOString() : null })),
    snapshots,
  )
}
