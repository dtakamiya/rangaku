import { test, expect } from '@playwright/test';
import { createServiceClient } from '@/src/lib/supabase/service';
import { loginAsParent, resetForE2E } from './fixtures/setup';

const email = process.env['TEST_PARENT_EMAIL'];
const password = process.env['TEST_PARENT_PASSWORD'];

test.skip(!email || !password, '親アカウント未設定');

const REWARD_NAME = 'E2E: テスト報酬';
const INITIAL_POINTS = 100;
const REWARD_COST = 30;

async function seedRedemptionFixtures(): Promise<void> {
  const supabase = createServiceClient();

  await supabase.from('redemption_requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('reward_catalog').delete().eq('name', REWARD_NAME);

  const { error: rewardErr } = await supabase
    .from('reward_catalog')
    .insert({ name: REWARD_NAME, description: 'E2E 用', point_cost: REWARD_COST, active: true });
  if (rewardErr) throw rewardErr;

  const { error: ledgerErr } = await supabase
    .from('points_ledger')
    .insert({ delta: INITIAL_POINTS, reason: 'parent_adjust' });
  if (ledgerErr) throw ledgerErr;
}

test.describe('報酬交換フロー', () => {
  test.beforeEach(async () => {
    await resetForE2E();
    await seedRedemptionFixtures();
  });

  test('子が申請 → 親が承認 → 子の残高が減る', async ({ browser }) => {
    const childContext = await browser.newContext();
    const parentContext = await browser.newContext();

    try {
      const childPage = await childContext.newPage();
      await childPage.goto('/login');
      await childPage.fill('input[name="pin"]', '1234');
      await childPage.click('button[type="submit"]');
      await expect(childPage).toHaveURL('/');
      await expect(childPage.getByText(`${INITIAL_POINTS} pt`).first()).toBeVisible();

      await childPage.goto('/rewards');
      await expect(childPage.getByText(REWARD_NAME)).toBeVisible();
      await childPage
        .getByRole('button', { name: new RegExp(`${REWARD_COST} pt でもらう`) })
        .click();
      await expect(
        childPage.getByRole('button', { name: /処理待ち/ }),
      ).toBeVisible({ timeout: 10_000 });

      const parentPage = await parentContext.newPage();
      await loginAsParent(parentPage);
      await parentPage.goto('/admin/redemptions');
      await expect(parentPage.getByText(REWARD_NAME)).toBeVisible();
      await parentPage.getByRole('button', { name: /承認/ }).first().click();
      await expect(parentPage.getByText(/承認済み/).first()).toBeVisible({ timeout: 15_000 });

      await childPage.goto('/');
      const expectedBalance = INITIAL_POINTS - REWARD_COST;
      await expect(
        childPage.getByText(`${expectedBalance} pt`).first(),
      ).toBeVisible({ timeout: 10_000 });
    } finally {
      await childContext.close();
      await parentContext.close();
    }
  });
});
