import { describe, it, expect } from 'vitest';
import { todayJst, monthJst, isoWeekJst, weekMondayJst, jstDayStartUtcIso } from '@/src/lib/time/jst';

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

describe('weekMondayJst', () => {
  it('2026-04-18(土) の月曜は 2026-04-13', () => {
    expect(weekMondayJst('2026-04-18')).toBe('2026-04-13');
  });

  it('2026-04-13(月) の月曜は自分自身', () => {
    expect(weekMondayJst('2026-04-13')).toBe('2026-04-13');
  });

  it('月跨ぎ: 2026-05-03(日) の月曜は 2026-04-27', () => {
    expect(weekMondayJst('2026-05-03')).toBe('2026-04-27');
  });
});

describe('jstDayStartUtcIso', () => {
  it('JST 2026-04-18 の開始 = UTC 2026-04-17T15:00:00Z', () => {
    expect(jstDayStartUtcIso('2026-04-18')).toBe('2026-04-17T15:00:00.000Z');
  });

  it('年跨ぎ: JST 2026-01-01 の開始 = UTC 2025-12-31T15:00:00Z', () => {
    expect(jstDayStartUtcIso('2026-01-01')).toBe('2025-12-31T15:00:00.000Z');
  });
});
