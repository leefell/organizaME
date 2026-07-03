import { z } from 'zod';

export const installmentSchema = z.object({
  title: z.string().min(1).max(255),
  total_amount: z.number().positive(),
  installment_count: z.number().int().min(2).max(120),
  start_date: z.string().or(z.date()),
  category_id: z.string().uuid().nullable().optional(),
  payment_method: z.string(),
  type: z.enum(['income', 'expense'])
});
