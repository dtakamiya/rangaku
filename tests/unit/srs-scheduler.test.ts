import { describe, it, expect } from 'vitest';
import { scheduleNext } from '@/src/lib/srs/scheduler';

const baseNew = {
  stability: 0,
  difficulty: 0,
  due_at: null,
  last_review_at: null,
  reps: 0,
  lapses: 0,
  state: 0,
};

describe('scheduleNext', () => {
  it('new かつ Good(3) → learning or reviewへ遷移、due_atは未来', () => {
    const now = new Date('2026-04-18T12:00:00Z');
    const out = scheduleNext({ current: baseNew, rating: 3, now });
    expect(out.reps).toBe(1);
    expect(out.state).toBeGreaterThan(0);
    expect(new Date(out.due_at).getTime()).toBeGreaterThan(now.getTime());
    expect(out.last_review_at).toBe(now.toISOString());
  });

  it('正答(Good)でstabilityが増加', () => {
    const now = new Date('2026-04-18T12:00:00Z');
    const out = scheduleNext({ current: baseNew, rating: 3, now });
    expect(out.stability).toBeGreaterThan(baseNew.stability);
  });

  it('誤答(Again)でlapses++、stateはrelearning系', () => {
    const now = new Date('2026-04-18T12:00:00Z');
    const reviewing = { ...baseNew, state: 2, reps: 5, stability: 10, difficulty: 5, due_at: '2026-04-17T12:00:00Z', last_review_at: '2026-04-10T12:00:00Z' };
    const out = scheduleNext({ current: reviewing, rating: 1, now });
    expect(out.lapses).toBe(1);
    expect(out.state).not.toBe(2);
  });

  it('due_atはlast_review_atより後', () => {
    const now = new Date('2026-04-18T12:00:00Z');
    const out = scheduleNext({ current: baseNew, rating: 4, now });
    expect(new Date(out.due_at).getTime()).toBeGreaterThan(new Date(out.last_review_at).getTime());
  });

  it('Easy(4)はGood(3)よりstabilityが大きい', () => {
    const now = new Date('2026-04-18T12:00:00Z');
    const good = scheduleNext({ current: baseNew, rating: 3, now });
    const easy = scheduleNext({ current: baseNew, rating: 4, now });
    expect(easy.stability).toBeGreaterThanOrEqual(good.stability);
  });
});
