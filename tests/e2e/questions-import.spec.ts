import { test, expect } from '@playwright/test';

const email = process.env['TEST_PARENT_EMAIL'];
const password = process.env['TEST_PARENT_PASSWORD'];
const baseURL = process.env['PLAYWRIGHT_TARGET_URL'] ?? 'http://localhost:3000';

test.skip(!email || !password, '親アカウント未設定');

test('親が問題一括登録ページを開いてUIを確認できる', async ({ page }) => {
  await page.goto(`${baseURL}/admin/login`, { waitUntil: 'networkidle' });
  await page.fill('input[name="email"]', email!);
  await page.fill('input[name="password"]', password!);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => url.pathname === '/admin', { timeout: 15_000 });

  await page.getByRole('link', { name: '一括登録' }).click();
  await page.waitForURL((url) => url.pathname === '/admin/questions/import');

  await expect(page.getByRole('heading', { name: '問題 一括登録' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'まとめて登録' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'サンプルに戻す' })).toBeVisible();

  const textarea = page.locator('textarea');
  const value = await textarea.inputValue();
  expect(value).toContain('subject');
  expect(value).toContain('choices');

  await textarea.fill('[{"subject":"存在しない","topic":"存在しない","stem":"?","choices":["a","b","c","d"],"correct_index":0,"difficulty":3}]');
  await page.getByRole('button', { name: 'まとめて登録' }).click();
  await expect(page.getByText(/トピックが見つかりません/)).toBeVisible({ timeout: 10_000 });
});
