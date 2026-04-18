import { test, expect } from '@playwright/test';

const email = process.env['TEST_PARENT_EMAIL'];
const password = process.env['TEST_PARENT_PASSWORD'];
const baseURL = process.env['PLAYWRIGHT_TARGET_URL'] ?? 'http://localhost:3000';

test.skip(!email || !password, '親アカウント未設定');

test('親がメール+パスワードでログインしダッシュボードに到達する', async ({ page }) => {
  await page.goto(`${baseURL}/admin/login`, { waitUntil: 'networkidle' });
  await expect(page.getByText('管理者ログイン')).toBeVisible();

  await page.fill('input[name="email"]', email!);
  await page.fill('input[name="password"]', password!);
  await page.locator('button[type="submit"]').first().click();

  await page.waitForURL((url) => url.pathname === '/admin', { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'ダッシュボード' })).toBeVisible();
  await expect(page.getByText(/登録問題数/)).toBeVisible();
  await expect(page.getByText(/総回答数/)).toBeVisible();
  await expect(page.getByText(/現在のポイント/)).toBeVisible();
  await expect(page.getByRole('link', { name: /問題登録/ })).toBeVisible();
});
