import { describe, it, expect } from 'vitest';
import { evaluateStreak, type StreakState } from '@/src/lib/streak/evaluate';

const base: StreakState = {
  current_days: 0,
  longest_days: 0,
  last_completed_date: null,
  freeze_tokens: 0,
  last_freeze_grant_month: null,
};

describe('evaluateStreak', () => {
  it('last_completed_date=null, 初回は何もしない（ただし月次freezeは付与）', () => {
    const out = evaluateStreak({ state: base, today: '2026-04-18', thisMonth: '2026-04' });
    expect(out.grantedFreeze).toBe(true);
    expect(out.state.freeze_tokens).toBe(1);
    expect(out.state.current_days).toBe(0);
    expect(out.freezeConsumed).toBe(0);
  });

  it('昨日達成 → 変化なし', () => {
    const state: StreakState = { ...base, current_days: 5, last_completed_date: '2026-04-17', last_freeze_grant_month: '2026-04' };
    const out = evaluateStreak({ state, today: '2026-04-18', thisMonth: '2026-04' });
    expect(out.state.current_days).toBe(5);
    expect(out.freezeConsumed).toBe(0);
    expect(out.grantedFreeze).toBe(false);
  });

  it('今日すでに達成 → 変化なし', () => {
    const state: StreakState = { ...base, current_days: 5, last_completed_date: '2026-04-18', last_freeze_grant_month: '2026-04' };
    const out = evaluateStreak({ state, today: '2026-04-18', thisMonth: '2026-04' });
    expect(out.state.current_days).toBe(5);
    expect(out.freezeConsumed).toBe(0);
  });

  it('1日空き + freeze有り → 1個消費して継続', () => {
    const state: StreakState = { ...base, current_days: 5, last_completed_date: '2026-04-16', freeze_tokens: 2, last_freeze_grant_month: '2026-04' };
    const out = evaluateStreak({ state, today: '2026-04-18', thisMonth: '2026-04' });
    expect(out.state.current_days).toBe(5);
    expect(out.state.freeze_tokens).toBe(1);
    expect(out.freezeConsumed).toBe(1);
  });

  it('2日空き + freeze 1個 → 不足、0リセット', () => {
    const state: StreakState = { ...base, current_days: 5, last_completed_date: '2026-04-15', freeze_tokens: 1, last_freeze_grant_month: '2026-04' };
    const out = evaluateStreak({ state, today: '2026-04-18', thisMonth: '2026-04' });
    expect(out.state.current_days).toBe(0);
    expect(out.state.freeze_tokens).toBe(0);
    expect(out.freezeConsumed).toBe(0);
  });

  it('2日空き + freeze 2個 → 2個消費で継続', () => {
    const state: StreakState = { ...base, current_days: 5, last_completed_date: '2026-04-15', freeze_tokens: 2, last_freeze_grant_month: '2026-04' };
    const out = evaluateStreak({ state, today: '2026-04-18', thisMonth: '2026-04' });
    expect(out.state.current_days).toBe(5);
    expect(out.state.freeze_tokens).toBe(0);
    expect(out.freezeConsumed).toBe(2);
  });

  it('月跨ぎ → 新月でfreeze +1 付与', () => {
    const state: StreakState = { ...base, current_days: 3, last_completed_date: '2026-03-31', freeze_tokens: 0, last_freeze_grant_month: '2026-03' };
    const out = evaluateStreak({ state, today: '2026-04-01', thisMonth: '2026-04' });
    expect(out.grantedFreeze).toBe(true);
    expect(out.state.freeze_tokens).toBe(1);
    expect(out.state.last_freeze_grant_month).toBe('2026-04');
    expect(out.state.current_days).toBe(3);
  });

  it('月次付与は上限2', () => {
    const state: StreakState = { ...base, freeze_tokens: 2, last_freeze_grant_month: '2026-03' };
    const out = evaluateStreak({ state, today: '2026-04-01', thisMonth: '2026-04' });
    expect(out.state.freeze_tokens).toBe(2);
    expect(out.grantedFreeze).toBe(true);
    expect(out.state.last_freeze_grant_month).toBe('2026-04');
  });
});
