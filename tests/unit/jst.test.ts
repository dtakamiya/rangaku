import { describe, it, expect } from 'vitest';
import { todayJst, monthJst, isoWeekJst } from '@/src/lib/time/jst';

describe('todayJst', () => {
  it('UTC 2026-04-17T15:00:00Z は JST 2026-04-18', () => {
    expect(todayJst(new Date('2026-04-17T15:00:00Z'))).toBe('2026-04-18');
  });

  it('UTC 2026-04-17T14:59:59Z は JST 2026-04-17', () => {
    expect(todayJst(new Date('2026-04-17T14:59:59Z'))).toBe('2026-04-17');
  });
});

describe('monthJst', () => {
  it('月初境界 UTC 2026-03-31T15:00:00Z は JST 2026-04', () => {
    expect(monthJst(new Date('2026-03-31T15:00:00Z'))).toBe('2026-04');
  });

  it('月末境界 UTC 2026-04-30T14:59:59Z は JST 2026-04', () => {
    expect(monthJst(new Date('2026-04-30T14:59:59Z'))).toBe('2026-04');
  });
});

describe('isoWeekJst', () => {
  it('2026-04-18(土) は W16', () => {
    expect(isoWeekJst(new Date('2026-04-18T12:00:00+09:00'))).toBe('2026-W16');
  });

  it('2026-04-20(月)は W17', () => {
    expect(isoWeekJst(new Date('2026-04-20T00:00:01+09:00'))).toBe('2026-W17');
  });

  it('1/1が金曜の年(2027) の 1/1 は前年 W53', () => {
    expect(isoWeekJst(new Date('2027-01-01T12:00:00+09:00'))).toBe('2026-W53');
  });
});
