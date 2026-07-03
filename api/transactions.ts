import { VercelRequest, VercelResponse } from '@vercel/node';
import { db } from './_lib/db.js';
import { authMiddleware } from './_lib/auth.js';
import { transactionSchema, patchSchema } from './_types/transactions.js';

async function handler(req: VercelRequest, res: VercelResponse) {
  const { method } = req;

  try {
    if (method === 'GET') {
      const { year, month } = req.query;
      let query = "SELECT * FROM transactions";
      let params: any[] = [];

      if (year && month) {
        const startDate = new Date(Number(year), Number(month), 1);
        const endDate = new Date(Number(year), Number(month) + 1, 0);
        query += " WHERE date >= $1 AND date <= $2";
        params = [startDate, endDate];
      }

      query += " ORDER BY date DESC";
      const result = await db.query(query, params);
      return res.status(200).json(result.rows);
    }

    if (method === 'POST') {
      const parsed = transactionSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
      
      const { id, title, amount, type, date, category_id, payment_method, notes, status, installment_plan_id } = parsed.data;
      const query = "INSERT INTO transactions (id, title, amount, type, date, category_id, payment_method, notes, status, installment_plan_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *";
      const result = await db.query(query, [id, title, amount, type, date, category_id, payment_method, notes, status, installment_plan_id]);
      return res.status(201).json(result.rows[0]);
    }

    if (method === 'PUT') {
      const { id } = req.query;
      const parsed = transactionSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
      
      const { title, amount, type, date, category_id, payment_method, notes, status } = parsed.data;
      const query = "UPDATE transactions SET title = $1, amount = $2, type = $3, date = $4, category_id = $5, payment_method = $6, notes = $7, status = $8 WHERE id = $9 RETURNING *";
      const result = await db.query(query, [title, amount, type, date, category_id, payment_method, notes, status, id]);
      return res.status(200).json(result.rows[0]);
    }

    if (method === 'PATCH') {
      const { id } = req.query;
      const parsed = patchSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
      
      const { status } = parsed.data;
      const query = "UPDATE transactions SET status = $1 WHERE id = $2 RETURNING *";
      const result = await db.query(query, [status, id]);
      return res.status(200).json(result.rows[0]);
    }

    if (method === 'DELETE') {
      const { id } = req.query;
      await db.query("DELETE FROM transactions WHERE id = $1", [id]);
      return res.status(204).end();
    }

    return res.status(405).end();
  } catch (error: any) {
    console.error("Transactions API Error:", error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export default authMiddleware(handler);
