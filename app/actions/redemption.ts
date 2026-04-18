'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { getCurrentBalance } from '@/src/lib/rewards/balance';
import {
  validateRedemption,
  DENY_MESSAGES,
  type RedemptionDenyReason,
} from '@/app/(child)/rewards/validate';

const UuidSchema = z.string().uuid();

async function requireChild(): Promise<void> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');
}

export type SubmitRedemptionResult =
  | { ok: true; requestId: string }
  | { ok: false; reason: RedemptionDenyReason | 'REWARD_NOT_FOUND' | 'INVALID_INPUT'; message: string };

export async function submitRedemption(rewardId: string): Promise<SubmitRedemptionResult> {
  await requireChild();
  const parsed = UuidSchema.safeParse(rewardId);
  if (!parsed.success) {
    return { ok: false, reason: 'INVALID_INPUT', message: '無効な申請だよ' };
  }

  const supabase = createServiceClient();

  const [{ data: reward, error: rewardErr }, { count: pendingCount, error: pendingErr }, balance]
    = await Promise.all([
      supabase
        .from('reward_catalog')
        .select('id, point_cost, active')
        .eq('id', parsed.data)
        .single(),
      supabase
        .from('redemption_requests')
        .select('id', { count: 'exact', head: true })
        .eq('reward_id', parsed.data)
        .eq('status', 'pending'),
      getCurrentBalance(supabase),
    ]);

  if (rewardErr || !reward) {
    return { ok: false, reason: 'REWARD_NOT_FOUND', message: 'ごほうびが見つからないよ' };
  }
  if (pendingErr) throw pendingErr;

  const check = validateRedemption({
    balance,
    pointCost: reward.point_cost,
    rewardActive: reward.active,
    hasPending: (pendingCount ?? 0) > 0,
  });

  if (!check.ok) {
    return { ok: false, reason: check.reason, message: DENY_MESSAGES[check.reason] };
  }

  const { data: inserted, error: insErr } = await supabase
    .from('redemption_requests')
    .insert({
      reward_id: reward.id,
      point_cost_snapshot: reward.point_cost,
      status: 'pending',
    })
    .select('id')
    .single();

  if (insErr || !inserted) throw insErr ?? new Error('INSERT_FAILED');

  revalidatePath('/rewards');
  return { ok: true, requestId: inserted.id };
}
