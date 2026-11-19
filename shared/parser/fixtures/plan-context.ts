import type { Category, ParserContext, PaymentMethod } from '../../types.ts'

// Fixture do plano (Task A2): hoje 2026-11-19 (quinta).
const cat = (id: string, keywords: string[] = []): Category => ({
  id, name: id, color: '#E4572E', emoji: '', keywords, monthlyBudgetCents: null, archivedAt: null,
})
const pm = (id: string, kind: PaymentMethod['kind'], extra: Partial<PaymentMethod> = {}): PaymentMethod => ({
  id, name: id, kind, aliases: [], closingDay: null, dueDay: null, limitCents: null, archivedAt: null, ...extra,
})

export const planContext: ParserContext = {
  today: '2026-11-19',
  categories: [
    cat('mercado', ['mercado', 'supermercado']),
    cat('comer-fora', ['restaurante', 'lanche']),
    cat('transporte', ['uber', '99', 'onibus']),
    cat('casa'),
  ],
  paymentMethods: [
    pm('pix', 'pix'),
    pm('nubank', 'credit', { aliases: ['nu', 'roxinho'], closingDay: 28, dueDay: 5 }),
    pm('dinheiro', 'cash'),
  ],
  memory: { almoco: { 'comer-fora': 5 }, pao: { mercado: 1, 'comer-fora': 1 } },
  defaults: { paymentMethodId: 'pix', creditCardId: 'nubank' },
}
