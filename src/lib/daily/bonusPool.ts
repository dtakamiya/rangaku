import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/src/types/db';

export interface BonusQuestion {
  id: string;
  stem: string;
  choices: string[];
}

export async function pickBonusQuestion(
  supabase: SupabaseClient<Database>,
): Promise<BonusQuestion | null> {
  const { count, error: countErr } = await supabase
    .from('questions')
    .select('*', { count: 'exact', head: true })
    .eq('active', true);
  if (countErr) throw countErr;
  if (!count || count === 0) return null;

  const offset = Math.floor(Math.random() * count);
  const { data, error } = await supabase
    .from('questions')
    .select('id, stem, choices')
    .eq('active', true)
    .range(offset, offset)
    .single();
  if (error || !data) throw error ?? new Error('bonus question fetch failed');

  return {
    id: data.id,
    stem: data.stem,
    choices: data.choices as string[],
  };
}
