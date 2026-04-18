import { test, expect } from '@playwright/test';
import { loginAsParent, resetForE2E } from './fixtures/setup';

const email = process.env['TEST_PARENT_EMAIL'];
const password = process.env['TEST_PARENT_PASSWORD'];

test.skip(!email || !password, '親アカウント未設定');

test.describe('parent dashboard + CSV', () => {
  test.beforeEach(async () => {
    await resetForE2E();
  });

  test('shows three dashboard sections', async ({ page }) => {
    await loginAsParent(page);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /苦手分野/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /学習量/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /コンテンツ在庫/ })).toBeVisible();
  });

  test('csv download returns questions and answers files', async ({ page, request, context }) => {
    await loginAsParent(page);
    const cookies = await context.cookies();
    const res = await request.get('/admin/export', {
      headers: { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join('; ') },
    });
    expect(res.status()).toBe(200);
    const contentType = res.headers()['content-type'] ?? '';
    expect(contentType).toMatch(/zip|csv|octet-stream/);
  });
});
