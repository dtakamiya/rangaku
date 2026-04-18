import { describe, it, expect } from 'vitest';
import {
  isLocked,
  recordFailure,
  recordSuccess,
  setAttempt,
  getAttempt,
  resetAttempt,
  MAX_ATTEMPTS,
  LOCK_DURATION_MS,
  type AttemptState,
} from '@/src/lib/auth/pinLock';

describe('pinLock', () => {
  const now = 1_700_000_000_000;

  it('returns not locked when no prior attempts', () => {
    expect(isLocked({ current: undefined, now })).toEqual({ isLocked: false, remainingMs: 0 });
  });

  it('accumulates failures up to MAX_ATTEMPTS - 1 without locking', () => {
    let state = recordFailure({ current: undefined, now });
    for (let i = 2; i < MAX_ATTEMPTS; i++) {
      state = recordFailure({ current: state, now });
      expect(state.lockedUntil).toBeNull();
      expect(state.count).toBe(i);
    }
  });

  it('locks at the 5th failure for 10 minutes', () => {
    let state = recordFailure({ current: undefined, now });
    for (let i = 2; i <= MAX_ATTEMPTS; i++) {
      state = recordFailure({ current: state, now });
    }
    expect(state.count).toBe(MAX_ATTEMPTS);
    expect(state.lockedUntil).toBe(now + LOCK_DURATION_MS);
    expect(isLocked({ current: state, now })).toEqual({
      isLocked: true,
      remainingMs: LOCK_DURATION_MS,
    });
  });

  it('unlocks once lock window passes', () => {
    const locked = { count: MAX_ATTEMPTS, lockedUntil: now + LOCK_DURATION_MS };
    expect(isLocked({ current: locked, now: now + LOCK_DURATION_MS + 1 })).toEqual({
      isLocked: false,
      remainingMs: 0,
    });
  });

  it('resets count after a successful login', () => {
    expect(recordSuccess()).toEqual({ count: 0, lockedUntil: null });
  });

  it('restarts counter from 1 after an expired lock', () => {
    const expired = { count: MAX_ATTEMPTS, lockedUntil: now - 1 };
    const next = recordFailure({ current: expired, now });
    expect(next.count).toBe(1);
    expect(next.lockedUntil).toBeNull();
  });

  it('resetAttempt removes entry', () => {
    setAttempt('k', { count: 3, lockedUntil: null });
    resetAttempt('k');
    expect(getAttempt('k')).toBeUndefined();
  });

  it('unlocks and resets count after lock window expires', () => {
    const base = 1_700_000_000_000;
    const locked: AttemptState = { count: MAX_ATTEMPTS, lockedUntil: base + LOCK_DURATION_MS };
    const afterWindow = base + LOCK_DURATION_MS + 1;
    expect(isLocked({ current: locked, now: afterWindow })).toEqual({
      isLocked: false,
      remainingMs: 0,
    });
    // After the lock window, recordFailure treats the expired lock as a fresh start: count resets to 1
    const next = recordFailure({ current: locked, now: afterWindow });
    expect(next.count).toBe(1);
    expect(next.lockedUntil).toBeNull();
  });
});
