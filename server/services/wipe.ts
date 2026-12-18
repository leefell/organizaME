import type { Db } from '../db/types.ts'
import {
  assistantProposals,
  categories,
  installmentPlans,
  parserMemory,
  paymentMethods,
  recurrences,
  savingsBoxes,
  savingsSnapshots,
  settings,
  statementPayments,
  storyViews,
  transactions,
} from '../db/schema.ts'

/**
 * Apaga todos os dados do app numa transação só. Fica o que é de login e do aparelho:
 * senha, passkeys, sessões, tokens de API, notificações e tema/lembrete dos ajustes.
 * A ordem respeita as chaves estrangeiras (filhos antes dos pais).
 */
export async function wipeAllData(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(statementPayments)
    await tx.delete(transactions)
    await tx.delete(installmentPlans)
    await tx.delete(recurrences)
    await tx.delete(parserMemory)
    await tx.update(settings).set({ defaultPaymentMethodId: null, defaultCreditCardId: null })
    await tx.delete(paymentMethods)
    await tx.delete(categories)
    await tx.delete(savingsSnapshots)
    await tx.delete(savingsBoxes)
    await tx.delete(assistantProposals)
    await tx.delete(storyViews)
  })
}
