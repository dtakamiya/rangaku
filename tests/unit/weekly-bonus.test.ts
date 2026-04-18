import { describe, it, expect } from 'vitest';
import { checkWeeklyBonus } from '@/src/lib/bonus/weekly';

describe('checkWeeklyBonus', () => {
  it('7日完遂 & 未付与週 → award', () => {
    const out = checkWeeklyBonus({
      completedDatesThisWeek: ['2026-04-13', '2026-04-14', '2026-04-15', '2026-04-16', '2026-04-17', '2026-04-18', '2026-04-19'],
      last_weekly_bonus_week: null,
      currentWeekKey: '2026-W16',
    });
    expect(out.award).toBe(true);
    expect(out.nextLastWeek).toBe('2026-W16');
  });

  it('6日完遂 → 不付与', () => {
    const out = checkWeeklyBonus({
      completedDatesThisWeek: ['2026-04-13', '2026-04-14', '2026-04-15', '2026-04-16', '2026-04-17', '2026-04-18'],
      last_weekly_bonus_week: null,
      currentWeekKey: '2026-W16',
    });
    expect(out.award).toBe(false);
    expect(out.nextLastWeek).toBe(null);
  });

  it('同じ週が既に付与済 → 不付与', () => {
    const out = checkWeeklyBonus({
      completedDatesThisWeek: ['2026-04-13', '2026-04-14', '2026-04-15', '2026-04-16', '2026-04-17', '2026-04-18', '2026-04-19'],
      last_weekly_bonus_week: '2026-W16',
      currentWeekKey: '2026-W16',
    });
    expect(out.award).toBe(false);
  });

  it('先週付与済 + 今週達成 → award', () => {
    const out = checkWeeklyBonus({
      completedDatesThisWeek: ['2026-04-20', '2026-04-21', '2026-04-22', '2026-04-23', '2026-04-24', '2026-04-25', '2026-04-26'],
      last_weekly_bonus_week: '2026-W16',
      currentWeekKey: '2026-W17',
    });
    expect(out.award).toBe(true);
    expect(out.nextLastWeek).toBe('2026-W17');
  });
});
