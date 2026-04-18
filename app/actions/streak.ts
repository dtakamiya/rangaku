'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/src/lib/supabase/server';
import { createServiceClient } from '@/src/lib/supabase/service';
import { canRefillThisMonth } from '@/src/lib/streak/refill';
import { todayJst } from '@/src/lib/time/jst';

const RefillSchema = z.object({ note: z.string().max(200).optional() });

export type RefillResult = { ok: true } | { error: string };

export async function refillStreak(formData: FormData): Promise<RefillResult> {
  const supabaseAuth = await createClient();
  const {
    data: { user },
  } = await supabaseAuth.auth.getUser();
  if (!user) redirect('/admin/login');

  const parsed = RefillSchema.safeParse({ note: formData.get('note') ?? undefined });
  if (!parsed.success) return { error: 'メモは200文字以内にしてください' };

  const supabase = createServiceClient();

  const { data: lastLog } = await supabase
    .from('streak_refill_log')
    .select('refilled_at')
    .order('refilled_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const verdict = canRefillThisMonth({
    lastRefilledIso: lastLog?.refilled_at ?? null,
    nowMs: Date.now(),
  });
  if (!verdict.allowed) return { error: verdict.reason };

  const { error: logError } = await supabase
    .from('streak_refill_log')
    .insert({ note: parsed.data.note ?? null });
  if (logError) {
    console.error('[refillStreak] log insert failed', logError);
    return { error: '補填ログの記録に失敗しました' };
  }

  const { data: streak, error: readError } = await supabase
    .from('streaks')
    .select('id, current_days, longest_days')
    .limit(1)
    .single();
  if (readError || !streak) {
    console.error('[refillStreak] streak read failed', readError);
    return { error: 'ストリークの取得に失敗しました' };
  }

  const nextCurrent = streak.current_days + 1;
  const nextLongest = Math.max(streak.longest_days, nextCurrent);
  const today = todayJst(new Date());

  const { error: updateError } = await supabase
    .from('streaks')
    .update({
      current_days: nextCurrent,
      longest_days: nextLongest,
      last_completed_date: today,
    })
    .eq('id', streak.id);
  if (updateError) {
    console.error('[refillStreak] streak update failed', updateError);
    return { error: 'ストリークの更新に失敗しました' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/streak');
  return { ok: true };
}
