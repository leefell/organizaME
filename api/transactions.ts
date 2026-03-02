import { VercelRequest, VercelResponse } from '@vercel/node';
import { db } from './_lib/db.js';
import { authMiddleware } from './_lib/auth.js';

async function handler(req: VercelRequest, res: VercelResponse) {
  const { method } = req;

  try {
    if (method === 'GET') {
      const { year, month } = req.query;
      let query = 'SELECT * FROM transactions';
      let params: any[] = [];

      if (year && month) {
        const startDate = new Date(Number(year), Number(month), 1);
        const endDate = new Date(Number(year), Number(month) + 1, 0);
        query += ' WHERE date >= $1 AND date <= $2';
        params = [startDate, endDate];
      }

      query += ' ORDER BY date DESC';
      const result = await db.query(query, params);
      return res.status(200).json(result.rows);
    }

    if (method === 'POST') {
      const { id, title, amount, type, date, category_id, payment_method, notes, status, installment_plan_id } = req.body;
      const query = \`
        INSERT INTO transactions (id, title, amount, type, date, category_id, payment_method, notes, status, installment_plan_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *
      \`;
      const result = await db.query(query, [id, title, amount, type, date, category_id, payment_method, notes, status, installment_plan_id]);
      return res.status(201).json(result.rows[0]);
    }

    if (method === 'DELETE') {
      const { id } = req.query;
      await db.query('DELETE FROM transactions WHERE id = $1', [id]);
      return res.status(204).end();
    }

    return res.status(405).end();
  } catch (error: any) {
    console.error(error);
    return res.status(500).json({ error: error.message });
  }
}

export default authMiddleware(handler);
