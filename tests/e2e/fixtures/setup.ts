import type { Page } from '@playwright/test';
import { createServiceClient } from '@/src/lib/supabase/service';

const baseURL = process.env['PLAYWRIGHT_TARGET_URL'] ?? 'http://localhost:3000';

export async function loginAsParent(page: Page): Promise<void> {
  const email = process.env['TEST_PARENT_EMAIL']!;
  const password = process.env['TEST_PARENT_PASSWORD']!;

  await page.goto(`${baseURL}/admin/login`, { waitUntil: 'networkidle' });
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => url.pathname === '/admin', { timeout: 15_000 });
}

export async function resetForE2E() {
  const supabase = createServiceClient();

  // イベント系を全消去（既存テスト互換）
  await supabase.from('answer_records').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('points_ledger').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('daily_missions').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('streak_refill_log').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  // streaks を初期状態に戻す
  const { data: streak } = await supabase.from('streaks').select('id').limit(1).single();
  if (streak) {
    await supabase
      .from('streaks')
      .update({
        current_days: 0,
        longest_days: 0,
        last_completed_date: null,
        freeze_tokens: 0,
        last_weekly_bonus_week: null,
        last_freeze_grant_month: null,
      })
      .eq('id', streak.id);
  }

  // srs_cards を new 状態に戻す
  await supabase
    .from('srs_cards')
    .update({
      stability: 0,
      difficulty: 0,
      due_at: null,
      last_review_at: null,
      reps: 0,
      lapses: 0,
      state: 0,
    })
    .neq('id', '00000000-0000-0000-0000-000000000000');

  // テスト問題を確実に1件だけ残す
  const { data: topic } = await supabase
    .from('topics')
    .select('id, subject:subjects!inner(name)')
    .eq('subject.name', '算数/数学')
    .limit(1)
    .single();
  if (!topic) throw new Error('算数トピックが見つからない（seedを確認）');

  await supabase.from('questions').delete().eq('stem', 'E2E: 2+3=?');
  await supabase.from('questions').delete().like('stem', 'E2E-extra:%');
  const { data: q } = await supabase
    .from('questions')
    .insert({
      topic_id: topic.id,
      stem: 'E2E: 2+3=?',
      choices: ['4', '5', '6', '7'],
      correct_index: 1,
      difficulty: 1,
    })
    .select()
    .single();
  if (q) await supabase.from('srs_cards').insert({ question_id: q.id });
}

export async function seedExtraQuestions(count: number) {
  const supabase = createServiceClient();
  const { data: topic } = await supabase
    .from('topics')
    .select('id, subject:subjects!inner(name)')
    .eq('subject.name', '算数/数学')
    .limit(1)
    .single();
  if (!topic) throw new Error('算数トピックが見つからない');

  const stems = Array.from({ length: count }, (_, i) => `E2E-extra: ${i + 1}+1=?`);
  await supabase.from('questions').delete().in('stem', stems);

  const { data: qs } = await supabase
    .from('questions')
    .insert(
      stems.map((stem, i) => ({
        topic_id: topic.id,
        stem,
        choices: [String(i), String(i + 1), String(i + 2), String(i + 3)],
        correct_index: 1,
        difficulty: 1,
      })),
    )
    .select();
  if (qs) {
    await supabase.from('srs_cards').insert(qs.map(q => ({ question_id: q.id })));
  }
}
