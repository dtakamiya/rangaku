import { createServiceClient } from '@/src/lib/supabase/service';
import { evaluateStreak } from '@/src/lib/streak/evaluate';
import { todayJst, monthJst } from '@/src/lib/time/jst';

export interface LazyCheckResult {
  freezeConsumed: number;
  grantedFreeze: boolean;
  currentDays: number;
  freezeTokens: number;
}

export async function lazyCheckStreak(now: Date = new Date()): Promise<LazyCheckResult> {
  const supabase = createServiceClient();
  const { data: streak, error } = await supabase
    .from('streaks')
    .select('id, current_days, longest_days, last_completed_date, freeze_tokens, last_freeze_grant_month')
    .limit(1)
    .single();
  if (error || !streak) {
    throw new Error('streaks row not found');
  }

  const today = todayJst(now);
  const thisMonth = monthJst(now);

  const result = evaluateStreak({
    state: {
      current_days: streak.current_days,
      longest_days: streak.longest_days,
      last_completed_date: streak.last_completed_date,
      freeze_tokens: streak.freeze_tokens,
      last_freeze_grant_month: streak.last_freeze_grant_month,
    },
    today,
    thisMonth,
  });

  const needsUpdate =
    result.freezeConsumed > 0 ||
    result.grantedFreeze ||
    result.state.current_days !== streak.current_days;

  if (needsUpdate) {
    await supabase
      .from('streaks')
      .update({
        current_days: result.state.current_days,
        longest_days: result.state.longest_days,
        last_completed_date: result.state.last_completed_date,
        freeze_tokens: result.state.freeze_tokens,
        last_freeze_grant_month: result.state.last_freeze_grant_month,
      })
      .eq('id', streak.id);
  }

  return {
    freezeConsumed: result.freezeConsumed,
    grantedFreeze: result.grantedFreeze,
    currentDays: result.state.current_days,
    freezeTokens: result.state.freeze_tokens,
  };
}
