import { VercelRequest, VercelResponse } from '@vercel/node';
import { v4 as uuidv4 } from 'uuid';
import { db } from './_lib/db.js';
import { authMiddleware } from './_lib/auth.js';

async function handler(req: VercelRequest, res: VercelResponse) {
  const { method } = req;

  try {
    if (method === 'GET') {
      const result = await db.query("SELECT * FROM installment_plans ORDER BY start_date DESC");
      return res.status(200).json(result.rows);
    }

    if (method === 'POST') {
      const { title, total_amount, installment_count, start_date, category_id, payment_method, type } = req.body;
      const planId = uuidv4();

      await db.query("BEGIN");

      try {
        await db.query(
          "INSERT INTO installment_plans (id, title, total_amount, installment_count, start_date, category_id, payment_method) VALUES ($1, $2, $3, $4, $5, $6, $7)",
          [planId, title, total_amount, installment_count, start_date, category_id, payment_method]
        );

        const amountPerInstallment = total_amount / installment_count;
        for (let i = 0; i < installment_count; i++) {
          const dueDate = new Date(start_date);
          dueDate.setMonth(dueDate.getMonth() + i);

          const installmentTitle = title + " (" + (i + 1) + "/" + installment_count + ")";

          await db.query(
            "INSERT INTO transactions (id, title, amount, type, date, category_id, payment_method, status, installment_plan_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
            [uuidv4(), installmentTitle, amountPerInstallment, type, dueDate, category_id, payment_method, "pending", planId]
          );
        }

        await db.query("COMMIT");
        return res.status(201).json({ id: planId });
      } catch (e) {
        await db.query("ROLLBACK");
        throw e;
      }
    }

    return res.status(405).end();
  } catch (error: any) {
    console.error("Installments API Error:", error);
    return res.status(500).json({ error: error.message });
  }
}

export default authMiddleware(handler);
