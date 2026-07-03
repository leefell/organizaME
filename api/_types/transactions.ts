import { z } from 'zod';

export const transactionSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(1).max(255),
  amount: z.number().positive(),
  type: z.enum(['income', 'expense']),
  date: z.string().or(z.date()),
  category_id: z.string().uuid().nullable().optional(),
  payment_method: z.string(),
  notes: z.string().nullable().optional(),
  status: z.enum(['paid', 'pending']),
  installment_plan_id: z.string().uuid().nullable().optional(),
});

export const patchSchema = z.object({
  status: z.enum(['paid', 'pending'])
});
