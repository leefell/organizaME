import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mockRequest, mockResponse } from './helpers/vercelMocks.js';
import bcrypt from 'bcryptjs';

// Mock dependencies
vi.mock('bcryptjs', () => ({
  default: {
    compare: vi.fn()
  }
}));
vi.mock('../api/_lib/auth.js', () => ({
  signToken: vi.fn().mockReturnValue('mock-jwt-token')
}));
vi.mock('../api/_lib/rateLimit.js', () => ({
  rateLimit: vi.fn().mockReturnValue(true) // Always allow by default
}));

import handler from '../api/auth.js';
import { rateLimit } from '../api/_lib/rateLimit.js';

describe('Auth Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ADMIN_PASSWORD_HASH = 'mocked-hash';
  });
  
  afterEach(() => {
    delete process.env.ADMIN_PASSWORD_HASH;
  });

  it('POST /api/auth - rejects non-POST requests', async () => {
    const req = mockRequest({ method: 'GET' });
    const res = mockResponse();

    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(405);
  });

  it('POST /api/auth - logs in with correct password', async () => {
    const req = mockRequest({
      method: 'POST',
      body: { password: 'correct-password' }
    });
    const res = mockResponse();

    (bcrypt.compare as any).mockResolvedValueOnce(true);

    await handler(req, res);

    expect(bcrypt.compare).toHaveBeenCalledWith('correct-password', 'mocked-hash');
    expect(res.setHeader).toHaveBeenCalled(); // Should set cookie
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ success: true });
  });

  it('POST /api/auth - rejects wrong password', async () => {
    const req = mockRequest({
      method: 'POST',
      body: { password: 'wrong-password' }
    });
    const res = mockResponse();

    (bcrypt.compare as any).mockResolvedValueOnce(false);

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid password' });
  });

  it('POST /api/auth - handles missing ADMIN_PASSWORD_HASH', async () => {
    delete process.env.ADMIN_PASSWORD_HASH;
    
    const req = mockRequest({
      method: 'POST',
      body: { password: 'any-password' }
    });
    const res = mockResponse();

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Internal Server Error' });
  });

  it('POST /api/auth - applies rate limiting', async () => {
    const req = mockRequest({
      method: 'POST',
      headers: { 'x-forwarded-for': '192.168.1.100' }
    });
    const res = mockResponse();

    (rateLimit as any).mockReturnValueOnce(false); // Simulate blocked

    await handler(req, res);

    expect(rateLimit).toHaveBeenCalledWith('192.168.1.100', 5, 60000);
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith({ error: 'Too many requests, please try again later' });
  });
});
