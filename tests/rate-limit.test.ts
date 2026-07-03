import { describe, it, expect, vi, beforeEach } from 'vitest';
import { rateLimit } from '../api/_lib/rateLimit.js';

describe('Rate Limiter Middleware', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('allows the first request', () => {
    const result = rateLimit('192.168.1.1', 5, 60000);
    expect(result).toBe(true);
  });

  it('allows multiple requests up to the limit', () => {
    const ip = '192.168.1.2';
    for (let i = 0; i < 5; i++) {
      expect(rateLimit(ip, 5, 60000)).toBe(true);
    }
  });

  it('blocks requests after the limit is reached', () => {
    const ip = '192.168.1.3';
    for (let i = 0; i < 5; i++) {
      rateLimit(ip, 5, 60000);
    }
    const blockedResult = rateLimit(ip, 5, 60000);
    expect(blockedResult).toBe(false);
  });

  it('resets the limit after the window expires', () => {
    const ip = '192.168.1.4';
    for (let i = 0; i < 5; i++) {
      rateLimit(ip, 5, 60000);
    }
    expect(rateLimit(ip, 5, 60000)).toBe(false);

    // Fast-forward time past the window (61 seconds)
    vi.advanceTimersByTime(61000);

    // Should be allowed again
    expect(rateLimit(ip, 5, 60000)).toBe(true);
  });

  it('handles isolated limits per IP', () => {
    const ip1 = '192.168.1.5';
    const ip2 = '192.168.1.6';

    // Exhaust IP1
    for (let i = 0; i < 5; i++) {
      rateLimit(ip1, 5, 60000);
    }
    expect(rateLimit(ip1, 5, 60000)).toBe(false);

    // IP2 should still be allowed
    expect(rateLimit(ip2, 5, 60000)).toBe(true);
  });
});
