import { test, expect } from '@playwright/test';
import { loginAsParent, resetForE2E } from './fixtures/setup';

const email = process.env['TEST_PARENT_EMAIL'];
const password = process.env['TEST_PARENT_PASSWORD'];

test.skip(!email || !password, '親アカウント未設定');

test.describe('streak refill', () => {
  test.beforeEach(async () => {
    await resetForE2E();
  });

  test('refills once and blocks second attempt in same month', async ({ page }) => {
    await loginAsParent(page);
    await page.goto('/admin/streak');
    await page.getByRole('button', { name: /今月の補填を使う/ }).click();
    await expect(page.getByText(/補填しました/)).toBeVisible({ timeout: 15_000 });

    // 再読み込みで disabled になることを確認
    await page.reload();
    const btn = page.getByRole('button', { name: /今月の補填を使う/ });
    await expect(btn).toBeDisabled();
    await expect(page.getByText(/月1回まで/)).toBeVisible();
  });
});
