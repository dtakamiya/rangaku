import { test, expect } from '@playwright/test';
import { createServiceClient } from '@/src/lib/supabase/service';
import { resetForE2E } from './fixtures/setup';

function daysAgoJst(now: Date, days: number): string {
  const tzOffsetMs = 9 * 60 * 60 * 1000;
  const shifted = new Date(now.getTime() + tzOffsetMs - days * 86_400_000);
  return shifted.toISOString().slice(0, 10);
}

function monthJst(now: Date): string {
  const tzOffsetMs = 9 * 60 * 60 * 1000;
  const shifted = new Date(now.getTime() + tzOffsetMs);
  return shifted.toISOString().slice(0, 7);
}

async function seedStreakWithGap(): Promise<void> {
  const supabase = createServiceClient();
  const { data: streak } = await supabase.from('streaks').select('id').limit(1).single();
  if (!streak) throw new Error('streaks 行が見つからない');
  const now = new Date();
  await supabase
    .from('streaks')
    .update({
      current_days: 5,
      longest_days: 5,
      last_completed_date: daysAgoJst(now, 2),
      freeze_tokens: 1,
      last_freeze_grant_month: monthJst(now),
    })
    .eq('id', streak.id);
}

test.describe('streak freeze 自動消費', () => {
  test.beforeEach(async () => {
    await resetForE2E();
    await seedStreakWithGap();
  });

  test('1日サボっても freeze_tokens があれば継続する', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name="pin"]', '1234');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('/');
    await expect(page.getByText(/freezeを使ったよ/)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('🔥 5日')).toBeVisible();

    const supabase = createServiceClient();
    const { data: after } = await supabase
      .from('streaks')
      .select('current_days, freeze_tokens')
      .limit(1)
      .single();
    expect(after?.current_days).toBe(5);
    expect(after?.freeze_tokens).toBe(0);
  });
});
