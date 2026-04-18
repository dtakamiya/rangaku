'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { calculatePoints } from '@/src/lib/points/calculate';
import { mapAnswerToFsrsRating } from '@/src/lib/srs/rating';
import { scheduleNext } from '@/src/lib/srs/scheduler';
import { getTodayMission } from '@/src/lib/daily/getOrCreateMission';
import { advanceStreakIfNeeded } from '@/src/lib/streak/update';
import { checkWeeklyBonus } from '@/src/lib/bonus/weekly';
import { todayJst, isoWeekJst } from '@/src/lib/time/jst';

const AnswerSchema = z.object({
  question_id: z.string().uuid(),
  selected_index: z.number().int().min(0).max(3),
  response_ms: z.number().int().min(0).max(10 * 60_000),
  bonus: z.boolean().default(false),
});

const MISSION_BONUS = 10;
const WEEKLY_BONUS = 50;

export interface AnswerResult {
  is_correct: boolean;
  correct_index: number;
  explanation: string | null;
  earned_points: number;
  is_mission_complete: boolean;
  mission_bonus: number;
  weekly_bonus: number;
  streak_days: number;
}

export async function submitAnswer(input: unknown): Promise<AnswerResult> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');

  const parsed = AnswerSchema.safeParse(input);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const now = new Date();

  const { data: q, error: qErr } = await supabase
    .from('questions')
    .select('id, correct_index, difficulty, explanation, active')
    .eq('id', parsed.data.question_id)
    .single();
  if (qErr || !q || !q.active) throw new Error('QUESTION_NOT_FOUND');

  const is_correct = q.correct_index === parsed.data.selected_index;
  const srs_rating = mapAnswerToFsrsRating({
    isCorrect: is_correct,
    responseMs: parsed.data.response_ms,
  });

  const today = todayJst(now);

  const mission = parsed.data.bonus ? null : await getTodayMission(supabase, today);

  const { data: streakRow } = await supabase
    .from('streaks')
    .select('current_days')
    .limit(1)
    .single();
  const streakDays = streakRow?.current_days ?? 0;

  const earned = is_correct ? calculatePoints({ difficulty: q.difficulty, streakDays }) : 0;

  const { data: card } = await supabase
    .from('srs_cards')
    .select('id, stability, difficulty, due_at, last_review_at, reps, lapses, state')
    .eq('question_id', q.id)
    .single();

  if (card) {
    const next = scheduleNext({
      current: {
        stability: card.stability,
        difficulty: card.difficulty,
        due_at: card.due_at,
        last_review_at: card.last_review_at,
        reps: card.reps,
        lapses: card.lapses,
        state: card.state,
      },
      rating: srs_rating,
      now,
    });
    await supabase
      .from('srs_cards')
      .update({
        stability: next.stability,
        difficulty: next.difficulty,
        due_at: next.due_at,
        last_review_at: next.last_review_at,
        reps: next.reps,
        lapses: next.lapses,
        state: next.state,
      })
      .eq('id', card.id);
  }

  const { data: ans, error: ansErr } = await supabase
    .from('answer_records')
    .insert({
      question_id: q.id,
      selected_index: parsed.data.selected_index,
      is_correct,
      response_ms: parsed.data.response_ms,
      srs_rating,
      daily_mission_id: mission?.id ?? null,
    })
    .select()
    .single();
  if (ansErr || !ans) throw ansErr ?? new Error('answer insert failed');

  if (is_correct && earned > 0) {
    await supabase.from('points_ledger').insert({
      delta: earned,
      reason: 'correct_answer',
      ref_id: ans.id,
    });
  }

  let is_mission_complete = false;
  let mission_bonus = 0;
  let weekly_bonus = 0;
  let streak_days_out = streakDays;

  if (mission) {
    const nextCompleted = mission.completed_count + 1;
    const willComplete = nextCompleted === mission.target_count && mission.completed_at === null;

    await supabase
      .from('daily_missions')
      .update({
        completed_count: nextCompleted,
        completed_at: willComplete ? now.toISOString() : mission.completed_at,
      })
      .eq('id', mission.id);

    if (willComplete) {
      is_mission_complete = true;
      mission_bonus = MISSION_BONUS;
      await supabase.from('points_ledger').insert({
        delta: MISSION_BONUS,
        reason: 'mission_complete',
        ref_id: mission.id,
      });

      const streakResult = await advanceStreakIfNeeded({ supabase, today });
      streak_days_out = streakResult.currentDays;

      const currentWeekKey = isoWeekJst(now);
      const weekStart = weekStartDate(today);
      const { data: completedThisWeek } = await supabase
        .from('daily_missions')
        .select('date')
        .gte('date', weekStart)
        .not('completed_at', 'is', null);
      const completedDates = (completedThisWeek ?? []).map(r => r.date);

      const { data: streakForBonus } = await supabase
        .from('streaks')
        .select('id, last_weekly_bonus_week')
        .limit(1)
        .single();

      const bonusCheck = checkWeeklyBonus({
        completedDatesThisWeek: completedDates,
        last_weekly_bonus_week: streakForBonus?.last_weekly_bonus_week ?? null,
        currentWeekKey,
      });

      if (bonusCheck.award && streakForBonus) {
        weekly_bonus = WEEKLY_BONUS;
        await supabase.from('points_ledger').insert({
          delta: WEEKLY_BONUS,
          reason: 'weekly_perfect',
          ref_id: mission.id,
        });
        await supabase
          .from('streaks')
          .update({ last_weekly_bonus_week: bonusCheck.nextLastWeek })
          .eq('id', streakForBonus.id);
      }
    }
  }

  revalidatePath('/');

  return {
    is_correct,
    correct_index: q.correct_index,
    explanation: q.explanation,
    earned_points: earned,
    is_mission_complete,
    mission_bonus,
    weekly_bonus,
    streak_days: streak_days_out,
  };
}

function weekStartDate(today: string): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const d = Number(today.slice(8, 10));
  const date = new Date(Date.UTC(y, m, d));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - (day - 1));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}
