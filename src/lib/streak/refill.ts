const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function jstYearMonth(epochMs: number): { y: number; m: number } {
  const d = new Date(epochMs + JST_OFFSET_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
}

export interface CanRefillInput {
  lastRefilledIso: string | null;
  nowMs: number;
}

export type CanRefillResult = { allowed: true } | { allowed: false; reason: string };

export function canRefillThisMonth(input: CanRefillInput): CanRefillResult {
  if (!input.lastRefilledIso) return { allowed: true };
  const last = jstYearMonth(new Date(input.lastRefilledIso).getTime());
  const now = jstYearMonth(input.nowMs);
  if (last.y === now.y && last.m === now.m) {
    return { allowed: false, reason: '今月はすでに補填済みです（月1回まで）' };
  }
  return { allowed: true };
}
