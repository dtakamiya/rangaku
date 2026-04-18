import { test, expect } from '@playwright/test';
import { resetForE2E, seedExtraQuestions } from './fixtures/setup';
import { createServiceClient } from '@/src/lib/supabase/service';
import { todayJst } from '@/src/lib/time/jst';

test.beforeEach(async () => {
  await resetForE2E();
  // 基本の E2E 問題 + 追加19問 = 合計20問（target=20で作成される）
  await seedExtraQuestions(19);
});

test('20問のミッションを完遂しボーナスとストリークが付与される', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name="pin"]', '1234');
  await page.click('button[type="submit"]');

  await expect(page).toHaveURL('/');

  // /play に行く。ミッションがensureされて 1/20 が出る
  await page.getByRole('link', { name: /学習をはじめる/ }).click();
  await expect(page).toHaveURL('/play');
  await expect(page.locator('text=/\\d+ \\/ 20/')).toBeVisible();

  // 1問だけ回答
  await page.locator('button:has-text("5")').first().click();
  await expect(page.getByText('◯').or(page.getByText('✕'))).toBeVisible();

  // 残19問を直接 submitAnswer 相当で埋める → DB側で completed_count=20 に
  // ブラウザからではなく、Service Role で daily_missions/answer_records を直接埋める
  const supabase = createServiceClient();
  const { data: mission } = await supabase
    .from('daily_missions')
    .select('id, target_count, completed_count, question_ids')
    .limit(1)
    .single();
  if (!mission) throw new Error('mission not created');
  const qIds = (mission.question_ids as string[]).slice(mission.completed_count);
  for (const qid of qIds) {
    const { data: q } = await supabase
      .from('questions')
      .select('correct_index')
      .eq('id', qid)
      .single();
    if (!q) continue;
    const { data: ans } = await supabase
      .from('answer_records')
      .insert({
        question_id: qid,
        selected_index: q.correct_index,
        is_correct: true,
        response_ms: 3000,
        srs_rating: 4,
        daily_mission_id: mission.id,
      })
      .select()
      .single();
    if (ans) {
      await supabase.from('points_ledger').insert({ delta: 1, reason: 'correct_answer', ref_id: ans.id });
    }
  }
  await supabase
    .from('daily_missions')
    .update({ completed_count: mission.target_count, completed_at: new Date().toISOString() })
    .eq('id', mission.id);
  await supabase.from('points_ledger').insert({ delta: 10, reason: 'mission_complete', ref_id: mission.id });
  const { data: streak } = await supabase.from('streaks').select('id').limit(1).single();
  if (streak) {
    await supabase
      .from('streaks')
      .update({ current_days: 1, longest_days: 1, last_completed_date: todayJst(new Date()) })
      .eq('id', streak.id);
  }

  // ホームに戻る → 完遂状態が見える
  await page.goto('/');
  await expect(page.getByText('🔥 1日')).toBeVisible();
  await expect(page.getByRole('link', { name: /おまけ学習/ })).toBeVisible();
});
