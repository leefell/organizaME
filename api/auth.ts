import { VercelRequest, VercelResponse } from '@vercel/node';
import bcrypt from 'bcryptjs';
import cookie from 'cookie';
import { signToken } from '../_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).end();

  const { password } = req.body;
  const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

  if (!adminPasswordHash) {
    return res.status(500).json({ error: 'Admin password hash not configured' });
  }

  const isValid = await bcrypt.compare(password, adminPasswordHash);

  if (!isValid) {
    return res.status(401).json({ error: 'Invalid password' });
  }

  const token = signToken({ role: 'admin' });

  res.setHeader('Set-Cookie', cookie.serialize('auth_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 24 * 7, // 1 week
    path: '/'
  }));

  return res.status(200).json({ success: true });
}
