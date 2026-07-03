import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mockRequest, mockResponse } from './helpers/vercelMocks.js';

// Mock dependencies BEFORE importing the handler
vi.mock('../api/_lib/db.js', () => ({
  db: { query: vi.fn() }
}));
vi.mock('../api/_lib/auth.js', () => ({
  authMiddleware: (fn: any) => fn // Bypass auth for route tests
}));

import handler from '../api/categories.js';
import { db } from '../api/_lib/db.js';

describe('Category Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /api/categories - returns categories', async () => {
    const req = mockRequest({ method: 'GET' });
    const res = mockResponse();
    const mockData = [{ id: '1', name: 'Food', color: '#ff0000' }];
    
    (db.query as any).mockResolvedValueOnce({ rows: mockData });

    await handler(req, res);

    expect(db.query).toHaveBeenCalledWith('SELECT * FROM categories ORDER BY name ASC');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(mockData);
  });

  it('POST /api/categories - creates a valid category', async () => {
    const req = mockRequest({
      method: 'POST',
      body: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Groceries',
        color: '#00ff00'
      }
    });
    const res = mockResponse();
    const mockCreated = { ...req.body };

    (db.query as any).mockResolvedValueOnce({ rows: [mockCreated] });

    await handler(req, res);

    expect(db.query).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(mockCreated);
  });

  it('POST /api/categories - rejects invalid payload (Zod validation)', async () => {
    const req = mockRequest({
      method: 'POST',
      body: {
        id: 'invalid-id',
        name: '', // Empty name
        color: 'red' // Invalid hex
      }
    });
    const res = mockResponse();

    await handler(req, res);

    // Should not call DB
    expect(db.query).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: 'Invalid input'
    }));
  });

  it('DELETE /api/categories - deletes a category', async () => {
    const req = mockRequest({
      method: 'DELETE',
      query: { id: '550e8400-e29b-41d4-a716-446655440000' }
    });
    const res = mockResponse();

    (db.query as any).mockResolvedValueOnce({ rowCount: 1 });

    await handler(req, res);

    expect(db.query).toHaveBeenCalledWith('DELETE FROM categories WHERE id = $1', ['550e8400-e29b-41d4-a716-446655440000']);
    expect(res.status).toHaveBeenCalledWith(204);
  });

  it('Handles database errors cleanly', async () => {
    const req = mockRequest({ method: 'GET' });
    const res = mockResponse();
    
    (db.query as any).mockRejectedValueOnce(new Error('Connection failed'));

    await handler(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Internal Server Error' });
  });
});
