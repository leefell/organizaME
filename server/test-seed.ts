import type { Category, PaymentMethod } from '../shared/types.ts'
import type { TestApp } from './test-utils.ts'

/** Cadastros da fixture do plano via API: categorias, formas (pix, nubank 28/5, dinheiro) e padrões. */
export async function seedBasics(t: TestApp, cookie: string) {
  const post = async <T>(path: string, body: unknown): Promise<T> => {
    const res = await t.req('POST', path, { cookie, body })
    if (res.status !== 201) throw new Error(`${path}: ${res.status} ${await res.text()}`)
    return (await res.json()) as T
  }
  const mercado = await post<Category>('/api/categories', { name: 'Mercado', color: '#E4572E', keywords: ['mercado', 'supermercado'] })
  const comerFora = await post<Category>('/api/categories', { name: 'Comer fora', color: '#F2A541', keywords: ['restaurante', 'lanche'], monthlyBudgetCents: 50000 })
  const transporte = await post<Category>('/api/categories', { name: 'Transporte', color: '#4A4E9C', keywords: ['uber', '99', 'onibus'] })
  const pix = await post<PaymentMethod>('/api/payment-methods', { name: 'Pix', kind: 'pix' })
  const nubank = await post<PaymentMethod>('/api/payment-methods', { name: 'Nubank', kind: 'credit', aliases: ['nu', 'roxinho'], closingDay: 28, dueDay: 5 })
  const dinheiro = await post<PaymentMethod>('/api/payment-methods', { name: 'Dinheiro', kind: 'cash' })
  await t.req('PATCH', '/api/settings', { cookie, body: { defaultPaymentMethodId: pix.id, defaultCreditCardId: nubank.id } })
  return { mercado, comerFora, transporte, pix, nubank, dinheiro }
}
