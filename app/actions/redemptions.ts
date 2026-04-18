'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient as createServerSupabaseClient } from '@/src/lib/supabase/server';
import { getChildSession } from '@/src/lib/auth/session';
import { getCurrentBalance } from '@/src/lib/rewards/balance';

const UuidSchema = z.string().uuid();
const RejectSchema = z.object({
  id: z.string().uuid(),
  note: z.string().max(500).optional().default(''),
});

async function requireChild(): Promise<void> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');
}

async function requireParent(): Promise<void> {
  const serverSupabase = await createServerSupabaseClient();
  const { data: { user } } = await serverSupabase.auth.getUser();
  if (!user) redirect('/admin/login');
}

export async function requestRedemption(rewardId: string): Promise<void> {
  await requireChild();
  const parsed = UuidSchema.safeParse(rewardId);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { data: reward, error } = await supabase
    .from('reward_catalog')
    .select('id, point_cost, active')
    .eq('id', parsed.data)
    .single();
  if (error || !reward || !reward.active) throw new Error('REWARD_NOT_FOUND');

  const { error: insErr } = await supabase.from('redemption_requests').insert({
    reward_id: reward.id,
    point_cost_snapshot: reward.point_cost,
    status: 'pending',
  });
  if (insErr) throw insErr;

  revalidatePath('/rewards');
}

export async function cancelRedemption(requestId: string): Promise<void> {
  await requireChild();
  const parsed = UuidSchema.safeParse(requestId);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { error, count } = await supabase
    .from('redemption_requests')
    .delete({ count: 'exact' })
    .eq('id', parsed.data)
    .eq('status', 'pending');
  if (error) throw error;
  if (!count) throw new Error('ALREADY_RESOLVED');

  revalidatePath('/rewards');
}

export async function approveRedemption(requestId: string): Promise<void> {
  await requireParent();
  const parsed = UuidSchema.safeParse(requestId);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { data: req, error: reqErr } = await supabase
    .from('redemption_requests')
    .select('id, point_cost_snapshot, status')
    .eq('id', parsed.data)
    .single();
  if (reqErr || !req) throw new Error('NOT_FOUND');
  if (req.status !== 'pending') throw new Error('ALREADY_RESOLVED');

  const balance = await getCurrentBalance(supabase);
  if (balance < req.point_cost_snapshot) throw new Error('INSUFFICIENT_BALANCE');

  const { error: updErr, count } = await supabase
    .from('redemption_requests')
    .update(
      { status: 'approved', resolved_at: new Date().toISOString() },
      { count: 'exact' },
    )
    .eq('id', req.id)
    .eq('status', 'pending');
  if (updErr) throw updErr;
  if (!count) throw new Error('ALREADY_RESOLVED');

  const { error: ledgerErr } = await supabase.from('points_ledger').insert({
    delta: -req.point_cost_snapshot,
    reason: 'redemption',
    ref_id: req.id,
  });
  if (ledgerErr) throw ledgerErr;

  revalidatePath('/admin/redemptions');
  revalidatePath('/admin');
  revalidatePath('/');
  revalidatePath('/rewards');
}

export async function rejectRedemption(requestId: string, note: string): Promise<void> {
  await requireParent();
  const parsed = RejectSchema.safeParse({ id: requestId, note });
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { error, count } = await supabase
    .from('redemption_requests')
    .update(
      {
        status: 'rejected',
        resolved_at: new Date().toISOString(),
        parent_note: parsed.data.note || null,
      },
      { count: 'exact' },
    )
    .eq('id', parsed.data.id)
    .eq('status', 'pending');
  if (error) throw error;
  if (!count) throw new Error('ALREADY_RESOLVED');

  revalidatePath('/admin/redemptions');
  revalidatePath('/admin');
  revalidatePath('/rewards');
}
