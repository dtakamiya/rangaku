import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/src/types/db';
import { buildQueue } from '@/src/lib/daily/buildQueue';

const DEFAULT_TARGET = 20;

export interface MissionRow {
  id: string;
  date: string;
  target_count: number;
  completed_count: number;
  completed_at: string | null;
  question_ids: string[];
}

function defaultShuffle<T>(arr: T[]): T[] {
  const next = [...arr];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = next[i];
    next[i] = next[j]!;
    next[j] = temp!;
  }
  return next;
}

export async function getTodayMission(
  supabase: SupabaseClient<Database>,
  today: string,
): Promise<MissionRow | null> {
  const { data, error } = await supabase
    .from('daily_missions')
    .select('id, date, target_count, completed_count, completed_at, question_ids')
    .eq('date', today)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    date: data.date,
    target_count: data.target_count,
    completed_count: data.completed_count,
    completed_at: data.completed_at,
    question_ids: (data.question_ids as string[]) ?? [],
  };
}

export async function ensureTodayMission(
  supabase: SupabaseClient<Database>,
  today: string,
): Promise<MissionRow | null> {
  const existing = await getTodayMission(supabase, today);
  if (existing) return existing;

  const nowIso = new Date().toISOString();

  const { data: dueCards, error: dueErr } = await supabase
    .from('srs_cards')
    .select('question_id, due_at')
    .lte('due_at', nowIso)
    .not('due_at', 'is', null)
    .order('due_at', { ascending: true });
  if (dueErr) throw dueErr;

  const { data: newQuestions, error: newErr } = await supabase
    .from('questions')
    .select('id, srs_cards!inner(state)')
    .eq('active', true)
    .eq('srs_cards.state', 0);
  if (newErr) throw newErr;

  const { data: upcomingCards, error: upcomingErr } = await supabase
    .from('srs_cards')
    .select('question_id, due_at')
    .gt('due_at', nowIso)
    .order('due_at', { ascending: true })
    .limit(DEFAULT_TARGET);
  if (upcomingErr) throw upcomingErr;

  const due = (dueCards ?? []).map(c => ({ question_id: c.question_id, due_at: c.due_at as string }));
  const newIds = (newQuestions ?? []).map(q => q.id);
  const upcoming = (upcomingCards ?? []).map(c => ({
    question_id: c.question_id,
    due_at: c.due_at as string,
  }));

  const queue = buildQueue({
    dueCards: due,
    newQuestionIds: newIds,
    target: DEFAULT_TARGET,
    shuffle: defaultShuffle,
    upcomingCards: upcoming,
  });

  if (queue.effectiveTarget === 0) return null;

  const { data: inserted, error: insErr } = await supabase
    .from('daily_missions')
    .insert({
      date: today,
      target_count: queue.effectiveTarget,
      question_ids: queue.questionIds,
    })
    .select('id, date, target_count, completed_count, completed_at, question_ids')
    .single();
  if (insErr || !inserted) throw insErr ?? new Error('mission insert failed');

  return {
    id: inserted.id,
    date: inserted.date,
    target_count: inserted.target_count,
    completed_count: inserted.completed_count,
    completed_at: inserted.completed_at,
    question_ids: (inserted.question_ids as string[]) ?? [],
  };
}
