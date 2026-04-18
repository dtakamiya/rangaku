'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { calculatePoints } from '@/src/lib/points/calculate';
import { mapAnswerToFsrsRating } from '@/src/lib/srs/rating';

const AnswerSchema = z.object({
  question_id: z.string().uuid(),
  selected_index: z.number().int().min(0).max(3),
  response_ms: z.number().int().min(0).max(10 * 60_000),
});

export interface AnswerResult {
  is_correct: boolean;
  correct_index: number;
  explanation: string | null;
  earned_points: number;
}

export async function submitAnswer(input: unknown): Promise<AnswerResult> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');

  const parsed = AnswerSchema.safeParse(input);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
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

  const { data: streak } = await supabase.from('streaks').select('current_days').single();
  const streakDays = streak?.current_days ?? 0;

  const earned = is_correct ? calculatePoints({ difficulty: q.difficulty, streakDays }) : 0;

  const { data: ans, error: ansErr } = await supabase
    .from('answer_records')
    .insert({
      question_id: q.id,
      selected_index: parsed.data.selected_index,
      is_correct,
      response_ms: parsed.data.response_ms,
      srs_rating,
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

  revalidatePath('/');

  return {
    is_correct,
    correct_index: q.correct_index,
    explanation: q.explanation,
    earned_points: earned,
  };
}
