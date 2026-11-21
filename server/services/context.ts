import { isNull } from 'drizzle-orm'
import type { ParserContext } from '../../shared/types.ts'
import { categories, parserMemory, paymentMethods } from '../db/schema.ts'
import type { Db } from '../db/types.ts'
import { getSettingsRow, toCategory, toPaymentMethod } from './mappers.ts'

/**
 * Contexto do leitor: categorias e formas ativas, memória aprendida e padrões.
 * Cartão padrão: o de Ajustes; sem ele, o único cartão ativo (spec 5.2).
 */
export async function loadParserContext(db: Db): Promise<Omit<ParserContext, 'today'>> {
  const [cats, pms, mem, s] = await Promise.all([
    db.select().from(categories).where(isNull(categories.archivedAt)).orderBy(categories.createdAt),
    db.select().from(paymentMethods).where(isNull(paymentMethods.archivedAt)).orderBy(paymentMethods.createdAt),
    db.select().from(parserMemory),
    getSettingsRow(db),
  ])
  const memory: ParserContext['memory'] = {}
  for (const m of mem) (memory[m.token] ??= {})[m.categoryId] = m.hits

  const active = new Set(pms.map((p) => p.id))
  const cards = pms.filter((p) => p.kind === 'credit')
  const defaultCard = s.defaultCreditCardId && active.has(s.defaultCreditCardId) ? s.defaultCreditCardId : cards.length === 1 ? cards[0]!.id : null

  return {
    categories: cats.map(toCategory),
    paymentMethods: pms.map(toPaymentMethod),
    memory,
    defaults: {
      paymentMethodId: s.defaultPaymentMethodId && active.has(s.defaultPaymentMethodId) ? s.defaultPaymentMethodId : null,
      creditCardId: defaultCard,
    },
  }
}
