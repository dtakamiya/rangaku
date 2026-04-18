import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/src/types/db';

export async function getCurrentBalance(
  supabase: SupabaseClient<Database>,
): Promise<number> {
  const { data, error } = await supabase
    .from('points_balance')
    .select('balance')
    .single();
  if (error) throw error;
  return data?.balance ?? 0;
}
