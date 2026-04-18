import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/src/types/db';

export interface AdvanceStreakInput {
  supabase: SupabaseClient<Database>;
  today: string;      // JST
}

export interface AdvanceStreakResult {
  currentDays: number;
  advanced: boolean;
}

export async function advanceStreakIfNeeded(input: AdvanceStreakInput): Promise<AdvanceStreakResult> {
  const { data: streak, error } = await input.supabase
    .from('streaks')
    .select('id, current_days, longest_days, last_completed_date')
    .limit(1)
    .single();
  if (error || !streak) throw new Error('streaks row not found');

  if (streak.last_completed_date === input.today) {
    return { currentDays: streak.current_days, advanced: false };
  }

  const nextCurrent = streak.current_days + 1;
  const nextLongest = Math.max(streak.longest_days, nextCurrent);

  await input.supabase
    .from('streaks')
    .update({
      current_days: nextCurrent,
      longest_days: nextLongest,
      last_completed_date: input.today,
    })
    .eq('id', streak.id);

  return { currentDays: nextCurrent, advanced: true };
}
