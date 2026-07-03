import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mockRequest, mockResponse } from './helpers/vercelMocks.js';

vi.mock('../api/_lib/db.js', () => ({
  db: { query: vi.fn() }
}));
vi.mock('../api/_lib/auth.js', () => ({
  authMiddleware: (fn: any) => fn 
}));

import handler from '../api/transactions.js';
import { db } from '../api/_lib/db.js';

describe('Transaction Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/transactions - fetches all when no query params', async () => {
    const req = mockRequest({ method: 'GET' });
    const res = mockResponse();
    const mockData = [{ id: '1', title: 'Salary', amount: 5000 }];
    
    (db.query as any).mockResolvedValueOnce({ rows: mockData });

    await handler(req, res);

    expect(db.query).toHaveBeenCalledWith('SELECT * FROM transactions ORDER BY date DESC', []);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(mockData);
  });

  it('GET /api/transactions - filters by year and month', async () => {
    const req = mockRequest({ 
      method: 'GET',
      query: { year: '2023', month: '9' } // Month is 0-indexed in JS dates, but 9 = October? Actually the code uses new Date(Number(year), Number(month), 1).
    });
    const res = mockResponse();
    
    (db.query as any).mockResolvedValueOnce({ rows: [] });

    await handler(req, res);

    const callArgs = (db.query as any).mock.calls[0];
    expect(callArgs[0]).toContain('WHERE date >= $1 AND date <= $2');
    expect(callArgs[1].length).toBe(2);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('POST /api/transactions - creates a valid transaction', async () => {
    const req = mockRequest({
      method: 'POST',
      body: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        title: 'Groceries',
        amount: 150.50,
        type: 'expense',
        date: '2023-10-27T10:00:00Z',
        payment_method: 'credit',
        status: 'paid'
      }
    });
    const res = mockResponse();

    (db.query as any).mockResolvedValueOnce({ rows: [req.body] });

    await handler(req, res);

    expect(db.query).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('POST /api/transactions - blocks invalid amount (Zod)', async () => {
    const req = mockRequest({
      method: 'POST',
      body: {
        title: 'Groceries',
        amount: -150.50, // Negative amount
        type: 'expense',
        date: '2023-10-27T10:00:00Z',
        payment_method: 'credit',
        status: 'paid'
      }
    });
    const res = mockResponse();

    await handler(req, res);

    expect(db.query).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('PATCH /api/transactions - updates status only', async () => {
    const req = mockRequest({
      method: 'PATCH',
      query: { id: '550e8400-e29b-41d4-a716-446655440001' },
      body: { status: 'paid' }
    });
    const res = mockResponse();

    (db.query as any).mockResolvedValueOnce({ rows: [{ id: req.query.id, status: 'paid' }] });

    await handler(req, res);

    expect(db.query).toHaveBeenCalledWith(
      'UPDATE transactions SET status = $1 WHERE id = $2 RETURNING *',
      ['paid', '550e8400-e29b-41d4-a716-446655440001']
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('PATCH /api/transactions - blocks invalid status update (Zod)', async () => {
    const req = mockRequest({
      method: 'PATCH',
      query: { id: '550e8400-e29b-41d4-a716-446655440001' },
      body: { status: 'hacked' } // Invalid status
    });
    const res = mockResponse();

    await handler(req, res);

    expect(db.query).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('DELETE /api/transactions - deletes a transaction', async () => {
    const req = mockRequest({
      method: 'DELETE',
      query: { id: '123' }
    });
    const res = mockResponse();

    await handler(req, res);

    expect(db.query).toHaveBeenCalledWith('DELETE FROM transactions WHERE id = $1', ['123']);
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
