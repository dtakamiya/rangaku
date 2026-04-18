export const MAX_ATTEMPTS = 5;
export const LOCK_DURATION_MS = 10 * 60 * 1000;

export interface AttemptState {
  count: number;
  lockedUntil: number | null;
}

export interface AttemptInput {
  current: AttemptState | undefined;
  now: number;
}

export interface AttemptEvaluation {
  isLocked: boolean;
  remainingMs: number;
}

export function isLocked({ current, now }: AttemptInput): AttemptEvaluation {
  if (!current || current.lockedUntil === null) return { isLocked: false, remainingMs: 0 };
  if (current.lockedUntil <= now) return { isLocked: false, remainingMs: 0 };
  return { isLocked: true, remainingMs: current.lockedUntil - now };
}

export function recordFailure({ current, now }: AttemptInput): AttemptState {
  const hadExpiredLock =
    current !== undefined && current.lockedUntil !== null && current.lockedUntil <= now;
  const priorCount = current && !hadExpiredLock ? current.count : 0;
  const count = priorCount + 1;

  if (count >= MAX_ATTEMPTS) {
    return { count, lockedUntil: now + LOCK_DURATION_MS };
  }
  return { count, lockedUntil: null };
}

export function recordSuccess(): AttemptState {
  return { count: 0, lockedUntil: null };
}

// Module-level store (sufficient for single-family deployment).
const globalForStore = globalThis as unknown as { __pinLockStore?: Map<string, AttemptState> };
if (!globalForStore.__pinLockStore) globalForStore.__pinLockStore = new Map();
const store = globalForStore.__pinLockStore;

export function getAttempt(key: string): AttemptState | undefined {
  return store.get(key);
}

export function setAttempt(key: string, state: AttemptState): void {
  store.set(key, state);
}

export function resetAttempt(key: string): void {
  store.delete(key);
}
