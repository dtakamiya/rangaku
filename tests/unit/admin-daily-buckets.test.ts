import { describe, it, expect } from 'vitest';
import { buildDailyBuckets } from '@/src/lib/admin/dailyBuckets';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('buildDailyBuckets', () => {
  it('creates N empty buckets in JST date order', () => {
    const now = Date.UTC(2026, 3, 18, 10, 0, 0); // 2026-04-18T10:00Z = JST 19:00
    const result = buildDailyBuckets([], now, 3);
    expect(result).toHaveLength(3);
    expect(result[result.length - 1]!.date).toBe('2026-04-18');
    expect(result[0]!.date).toBe('2026-04-16');
    for (const b of result) {
      expect(b.answered).toBe(0);
      expect(b.correct).toBe(0);
    }
  });

  it('aggregates answered and correct counts per JST date', () => {
    const base = Date.UTC(2026, 3, 18, 10, 0, 0);
    const rows = [
      { answered_at: new Date(base).toISOString(), is_correct: true },
      { answered_at: new Date(base - MS_PER_DAY).toISOString(), is_correct: false },
      { answered_at: new Date(base - MS_PER_DAY).toISOString(), is_correct: true },
    ];
    const result = buildDailyBuckets(rows, base, 3);
    const today = result.find((b) => b.date === '2026-04-18')!;
    const yesterday = result.find((b) => b.date === '2026-04-17')!;
    expect(today.answered).toBe(1);
    expect(today.correct).toBe(1);
    expect(yesterday.answered).toBe(2);
    expect(yesterday.correct).toBe(1);
  });

  it('ignores rows outside the window', () => {
    const base = Date.UTC(2026, 3, 18, 0, 0, 0);
    const rows = [{ answered_at: new Date(base - 40 * MS_PER_DAY).toISOString(), is_correct: true }];
    const result = buildDailyBuckets(rows, base, 30);
    expect(result.reduce((sum, b) => sum + b.answered, 0)).toBe(0);
  });
});
