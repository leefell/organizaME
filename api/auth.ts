import { VercelRequest, VercelResponse } from '@vercel/node';
import bcrypt from 'bcryptjs';
import cookie from 'cookie';
import { signToken } from './_lib/auth.js';
import { rateLimit } from './_lib/rateLimit.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).end();

  // Basic IP-based rate limiting (5 requests per minute)
  const clientIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const ipString = Array.isArray(clientIp) ? clientIp[0] : clientIp;
  
  if (!rateLimit(ipString, 5, 60 * 1000)) {
    return res.status(429).json({ error: 'Too many requests, please try again later' });
  }

  const { password } = req.body;
  const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

  if (!adminPasswordHash) {
    console.error('ADMIN_PASSWORD_HASH not set');
    return res.status(500).json({ error: 'Internal Server Error' });
  }

  try {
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
  } catch (error: any) {
    console.error('Auth error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
