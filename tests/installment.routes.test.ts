import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mockRequest, mockResponse } from './helpers/vercelMocks.js';

vi.mock('../api/_lib/db.js', () => ({
  db: { query: vi.fn() }
}));
vi.mock('../api/_lib/auth.js', () => ({
  authMiddleware: (fn: any) => fn 
}));

import handler from '../api/installments.js';
import { db } from '../api/_lib/db.js';

describe('Installment Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/installments - returns plans', async () => {
    const req = mockRequest({ method: 'GET' });
    const res = mockResponse();
    
    (db.query as any).mockResolvedValueOnce({ rows: [] });

    await handler(req, res);

    expect(db.query).toHaveBeenCalledWith('SELECT * FROM installment_plans ORDER BY start_date DESC');
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('POST /api/installments - creates plan and transactions', async () => {
    const req = mockRequest({
      method: 'POST',
      body: {
        title: 'TV Purchase',
        total_amount: 1000,
        installment_count: 4,
        start_date: '2023-01-01T10:00:00Z',
        payment_method: 'credit',
        type: 'expense'
      }
    });
    const res = mockResponse();

    await handler(req, res);

    // 1 BEGIN + 1 Insert Plan + 4 Insert Transactions + 1 COMMIT = 7 queries
    expect(db.query).toHaveBeenCalledTimes(7);
    
    const calls = (db.query as any).mock.calls;
    expect(calls[0][0]).toBe('BEGIN');
    expect(calls[1][0]).toContain('INSERT INTO installment_plans');
    expect(calls[2][0]).toContain('INSERT INTO transactions'); // Installment 1
    expect(calls[5][0]).toContain('INSERT INTO transactions'); // Installment 4
    expect(calls[6][0]).toBe('COMMIT');

    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('POST /api/installments - rolls back on transaction error', async () => {
    const req = mockRequest({
      method: 'POST',
      body: {
        title: 'TV Purchase',
        total_amount: 1000,
        installment_count: 2,
        start_date: '2023-01-01T10:00:00Z',
        payment_method: 'credit',
        type: 'expense'
      }
    });
    const res = mockResponse();

    // Make the INSERT into transactions fail
    (db.query as any).mockImplementation((query: string) => {
      if (query.includes('INSERT INTO transactions')) {
        return Promise.reject(new Error('DB constraint failed'));
      }
      return Promise.resolve();
    });

    await handler(req, res);

    const calls = (db.query as any).mock.calls;
    // BEGIN, Insert Plan, Insert Transaction (throws), ROLLBACK
    expect(calls[calls.length - 1][0]).toBe('ROLLBACK');
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('POST /api/installments - blocks invalid input (Zod)', async () => {
    const req = mockRequest({
      method: 'POST',
      body: {
        title: 'TV Purchase',
        total_amount: 1000,
        installment_count: 0, // Invalid (min 2)
        start_date: '2023-01-01T10:00:00Z',
        payment_method: 'credit',
        type: 'expense'
      }
    });
    const res = mockResponse();

    await handler(req, res);

    expect(db.query).not.toHaveBeenCalled(); // No DB calls
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
