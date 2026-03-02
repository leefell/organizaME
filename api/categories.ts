import { VercelRequest, VercelResponse } from '@vercel/node';
import { db } from './_lib/db.js';
import { authMiddleware } from './_lib/auth.js';

async function handler(req: VercelRequest, res: VercelResponse) {
  const { method } = req;

  try {
    if (method === 'GET') {
      const result = await db.query('SELECT * FROM categories ORDER BY name ASC');
      return res.status(200).json(result.rows);
    }

    if (method === 'POST') {
      const { id, name, color } = req.body;
      const result = await db.query(
        'INSERT INTO categories (id, name, color) VALUES ($1, $2, $3) RETURNING *',
        [id, name, color]
      );
      return res.status(201).json(result.rows[0]);
    }

    if (method === 'DELETE') {
      const { id } = req.query;
      await db.query('DELETE FROM categories WHERE id = $1', [id]);
      return res.status(204).end();
    }

    return res.status(405).end();
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export default authMiddleware(handler);
