import { VercelRequest, VercelResponse } from '@vercel/node';
import { db, initDbSql } from './_lib/db.js';
import { authMiddleware } from './_lib/auth.js';

async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    await db.query(initDbSql);
    return res.status(200).json({ message: 'Database initialized successfully' });
  } catch (error: any) {
    console.error("Init API Error:", error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export default authMiddleware(handler);
