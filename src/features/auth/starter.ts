import type { CategoryCreate, PaymentMethodCreate } from '@shared/schemas.ts'
import type { ApiClient } from '@/api/client.ts'

/** Ponto de partida opcional no primeiro acesso: o banco nasce vazio e o leitor precisa de categorias. */
export const STARTER_CATEGORIES: CategoryCreate[] = [
  { name: 'Mercado', color: '#4F6B2A', emoji: '🛒', keywords: ['mercado', 'supermercado', 'feira', 'hortifruti', 'padaria'] },
  { name: 'Comer fora', color: '#C8431F', emoji: '🍽️', keywords: ['almoco', 'jantar', 'restaurante', 'lanche', 'ifood', 'cafe'] },
  { name: 'Transporte', color: '#4A4E9C', emoji: '🚌', keywords: ['uber', '99', 'onibus', 'metro', 'gasolina', 'estacionamento'] },
  { name: 'Casa', color: '#F2A541', emoji: '🏠', keywords: ['aluguel', 'luz', 'agua', 'internet', 'condominio', 'gas'] },
  { name: 'Lazer', color: '#E86F8E', emoji: '🎬', keywords: ['cinema', 'show', 'bar', 'jogo', 'viagem'] },
  { name: 'Saúde', color: '#4F6B2A', emoji: '💊', keywords: ['farmacia', 'remedio', 'academia', 'consulta', 'dentista'] },
  { name: 'Assinaturas', color: '#4A4E9C', emoji: '📺', keywords: ['netflix', 'spotify', 'assinatura', 'icloud'] },
  { name: 'Compras', color: '#E86F8E', emoji: '🛍️', keywords: ['roupa', 'tenis', 'presente', 'amazon'] },
  { name: 'Trabalho', color: '#C8431F', emoji: '💼', keywords: ['salario', 'freela', 'pagamento'] },
]

export const STARTER_METHODS: PaymentMethodCreate[] = [
  { name: 'Pix', kind: 'pix', aliases: ['pix'] },
  { name: 'Débito', kind: 'debit', aliases: ['debito'] },
  { name: 'Dinheiro', kind: 'cash', aliases: ['dinheiro', 'especie'] },
]

export async function applyStarter(api: ApiClient) {
  for (const c of STARTER_CATEGORIES) await api.createCategory(c)
  const methods = []
  for (const m of STARTER_METHODS) methods.push(await api.createPaymentMethod(m))
  await api.updateSettings({ defaultPaymentMethodId: methods[0]!.id })
}
