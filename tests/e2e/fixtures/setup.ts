import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../../src/types/db';

function createServiceClient() {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) {
    throw new Error(
      'Missing Supabase env vars. Ensure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.'
    );
  }
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function resetForE2E(): Promise<void> {
  const supabase = createServiceClient();

  // 1. answer_records と points_ledger を全削除
  await supabase
    .from('answer_records')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');

  await supabase
    .from('points_ledger')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');

  // 2. 「算数/数学」科目の最初の topic を取得
  const { data: subject } = await supabase
    .from('subjects')
    .select('id')
    .or('name.ilike.%算数%,name.ilike.%数学%,name.ilike.%math%')
    .order('order_idx', { ascending: true })
    .limit(1)
    .maybeSingle();

  let topicId: string;

  if (subject) {
    const { data: topic } = await supabase
      .from('topics')
      .select('id')
      .eq('subject_id', subject.id)
      .order('order_idx', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!topic) {
      throw new Error('No topic found for math subject');
    }
    topicId = topic.id;
  } else {
    // fallback: 任意の topic を使用
    const { data: topic } = await supabase
      .from('topics')
      .select('id')
      .order('order_idx', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!topic) {
      throw new Error('No topics found in database');
    }
    topicId = topic.id;
  }

  // 3. 既存のテスト用問題があれば削除（SRS cardも連鎖削除）
  const { data: existing } = await supabase
    .from('questions')
    .select('id')
    .eq('stem', 'E2E: 2+3=?')
    .maybeSingle();

  if (existing) {
    await supabase
      .from('srs_cards')
      .delete()
      .eq('question_id', existing.id);

    await supabase
      .from('questions')
      .delete()
      .eq('id', existing.id);
  }

  // 4. 新規で問題を作成
  const { data: question, error: qErr } = await supabase
    .from('questions')
    .insert({
      stem: 'E2E: 2+3=?',
      choices: ['4', '5', '6', '7'],
      correct_index: 1,
      difficulty: 1,
      topic_id: topicId,
      active: true,
    })
    .select()
    .single();

  if (qErr || !question) {
    throw new Error(`Failed to create test question: ${qErr?.message}`);
  }

  // 5. 対応する srs_cards を insert
  const { error: srsErr } = await supabase.from('srs_cards').insert({
    question_id: question.id,
    difficulty: 0.3,
    stability: 1.0,
    state: 0,
    reps: 0,
    lapses: 0,
  });

  if (srsErr) {
    throw new Error(`Failed to create srs_card: ${srsErr.message}`);
  }
}
