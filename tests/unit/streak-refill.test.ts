import { describe, it, expect } from 'vitest';
import { canRefillThisMonth } from '@/src/lib/streak/refill';

describe('canRefillThisMonth', () => {
  const now = Date.UTC(2026, 3, 18, 10, 0, 0); // 2026-04-18 JST 19:00

  it('allows when no prior refill', () => {
    expect(canRefillThisMonth({ lastRefilledIso: null, nowMs: now })).toEqual({ allowed: true });
  });

  it('allows when last refill is in a previous JST month', () => {
    const prev = Date.UTC(2026, 2, 31, 0, 0, 0);
    expect(canRefillThisMonth({ lastRefilledIso: new Date(prev).toISOString(), nowMs: now }))
      .toEqual({ allowed: true });
  });

  it('denies when last refill is in the same JST month', () => {
    const sameMonth = Date.UTC(2026, 3, 1, 15, 0, 0);
    const result = canRefillThisMonth({ lastRefilledIso: new Date(sameMonth).toISOString(), nowMs: now });
    expect(result.allowed).toBe(false);
  });

  it('respects JST boundary at month end', () => {
    // 2026-03-31T15:00Z は JST では 2026-04-01 00:00 → 4月とみなす
    const boundary = Date.UTC(2026, 2, 31, 15, 30, 0);
    const result = canRefillThisMonth({ lastRefilledIso: new Date(boundary).toISOString(), nowMs: now });
    expect(result.allowed).toBe(false);
  });
});
