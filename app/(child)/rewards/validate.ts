export type RedemptionDenyReason =
  | 'REWARD_INACTIVE'
  | 'DUPLICATE_PENDING'
  | 'INSUFFICIENT_BALANCE';

export type RedemptionCheckResult =
  | { ok: true }
  | { ok: false; reason: RedemptionDenyReason };

export interface RedemptionCheckInput {
  balance: number;
  pointCost: number;
  rewardActive: boolean;
  hasPending: boolean;
}

export function validateRedemption(
  input: Readonly<RedemptionCheckInput>,
): RedemptionCheckResult {
  if (!input.rewardActive) return { ok: false, reason: 'REWARD_INACTIVE' };
  if (input.hasPending) return { ok: false, reason: 'DUPLICATE_PENDING' };
  if (input.balance < input.pointCost) {
    return { ok: false, reason: 'INSUFFICIENT_BALANCE' };
  }
  return { ok: true };
}

export const DENY_MESSAGES: Record<RedemptionDenyReason, string> = {
  REWARD_INACTIVE: 'このごほうびは今もらえないよ',
  DUPLICATE_PENDING: '同じごほうびを申請ちゅうだよ',
  INSUFFICIENT_BALANCE: 'ポイントがたりないよ',
};
