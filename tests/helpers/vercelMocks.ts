import { vi } from 'vitest';
import { VercelRequest, VercelResponse } from '@vercel/node';

export const mockRequest = (options: any = {}) => ({
  method: options.method || 'GET',
  query: options.query || {},
  body: options.body || {},
  headers: options.headers || {},
  socket: { remoteAddress: '127.0.0.1' },
  ...options
}) as unknown as VercelRequest;

export const mockResponse = () => {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  res.end = vi.fn().mockReturnValue(res);
  res.setHeader = vi.fn().mockReturnValue(res);
  return res as VercelResponse;
};
