import { VercelRequest, VercelResponse } from '@vercel/node';
import { db } from './_lib/db.js';
import { authMiddleware } from './_lib/auth.js';
import { postCategorySchema } from './_types/categories.js';

async function handler(req: VercelRequest, res: VercelResponse) {
  const { method } = req;

  try {
    if (method === 'GET') {
      const result = await db.query('SELECT * FROM categories ORDER BY name ASC');
      return res.status(200).json(result.rows);
    }

    if (method === 'POST') {
      const parsed = postCategorySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid input', details: parsed.error.issues });
      }
      const { id, name, color } = parsed.data;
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
    console.error("Categories API Error:", error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export default authMiddleware(handler);
