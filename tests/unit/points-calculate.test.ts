import { describe, it, expect } from 'vitest';
import { calculatePoints } from '@/src/lib/points/calculate';

describe('calculatePoints', () => {
  it('難易度1・ストリーク0日: 1pt', () => {
    expect(calculatePoints({ difficulty: 1, streakDays: 0 })).toBe(1);
  });

  it('難易度3・ストリーク0日: 3pt', () => {
    expect(calculatePoints({ difficulty: 3, streakDays: 0 })).toBe(3);
  });

  it('難易度5・ストリーク0日: 5pt', () => {
    expect(calculatePoints({ difficulty: 5, streakDays: 0 })).toBe(5);
  });

  it('難易度1・ストリーク30日: 2pt (boost x2.0)', () => {
    expect(calculatePoints({ difficulty: 1, streakDays: 30 })).toBe(2);
  });

  it('難易度1・ストリーク60日: 2pt (上限2.0)', () => {
    expect(calculatePoints({ difficulty: 1, streakDays: 60 })).toBe(2);
  });

  it('難易度3・ストリーク15日: round(3 × 1.5) = 5pt', () => {
    expect(calculatePoints({ difficulty: 3, streakDays: 15 })).toBe(5);
  });

  it('範囲外の難易度は例外', () => {
    expect(() => calculatePoints({ difficulty: 0, streakDays: 0 })).toThrow();
    expect(() => calculatePoints({ difficulty: 6, streakDays: 0 })).toThrow();
  });

  it('負のストリークは0として扱う', () => {
    expect(calculatePoints({ difficulty: 2, streakDays: -5 })).toBe(2);
  });
});
