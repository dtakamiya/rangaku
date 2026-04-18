import { describe, it, expect } from 'vitest';
import {
  validateRedemption,
  DENY_MESSAGES,
} from '@/app/(child)/rewards/validate';

describe('validateRedemption', () => {
  const base = {
    balance: 100,
    pointCost: 50,
    rewardActive: true,
    hasPending: false,
  };

  it('正常申請: 残高十分・pendingなし・activeは ok=true', () => {
    expect(validateRedemption(base)).toEqual({ ok: true });
  });

  it('正常申請: 残高ちょうど同じでもOK', () => {
    expect(validateRedemption({ ...base, balance: 50 })).toEqual({ ok: true });
  });

  it('残高不足: balance < pointCost で INSUFFICIENT_BALANCE', () => {
    const result = validateRedemption({ ...base, balance: 49 });
    expect(result).toEqual({ ok: false, reason: 'INSUFFICIENT_BALANCE' });
  });

  it('残高不足: balance=0 でも拒否される', () => {
    const result = validateRedemption({ ...base, balance: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('INSUFFICIENT_BALANCE');
  });

  it('重複pending: hasPending=true で DUPLICATE_PENDING', () => {
    const result = validateRedemption({ ...base, hasPending: true });
    expect(result).toEqual({ ok: false, reason: 'DUPLICATE_PENDING' });
  });

  it('重複pending: 残高不足より優先される', () => {
    const result = validateRedemption({
      ...base,
      balance: 0,
      hasPending: true,
    });
    expect(result).toEqual({ ok: false, reason: 'DUPLICATE_PENDING' });
  });

  it('無効報酬: rewardActive=false で REWARD_INACTIVE', () => {
    const result = validateRedemption({ ...base, rewardActive: false });
    expect(result).toEqual({ ok: false, reason: 'REWARD_INACTIVE' });
  });

  it('無効報酬: 他のエラーより優先される', () => {
    const result = validateRedemption({
      balance: 0,
      pointCost: 100,
      rewardActive: false,
      hasPending: true,
    });
    expect(result).toEqual({ ok: false, reason: 'REWARD_INACTIVE' });
  });
});

describe('DENY_MESSAGES', () => {
  it('3つのdeny reasonすべてにメッセージがある', () => {
    expect(DENY_MESSAGES.INSUFFICIENT_BALANCE).toBeTruthy();
    expect(DENY_MESSAGES.DUPLICATE_PENDING).toBeTruthy();
    expect(DENY_MESSAGES.REWARD_INACTIVE).toBeTruthy();
  });
});
