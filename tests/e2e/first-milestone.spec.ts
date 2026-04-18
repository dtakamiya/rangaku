import { test, expect } from '@playwright/test';
import { resetForE2E } from './fixtures/setup';

test.beforeEach(async () => {
  await resetForE2E();
});

test('1問回答して1pt獲得できる', async ({ page }) => {
  // 1. /login にアクセス
  await page.goto('/login');

  // 2. PIN入力
  await page.fill('input[name="pin"]', '1234');

  // 3. ログインボタンをクリック
  await page.click('button[type="submit"]');

  // 4. ホーム画面（/）に遷移し「0 pt」表示を確認
  await page.waitForURL('/');
  await expect(page.getByText('0 pt')).toBeVisible();

  // 5. 「学習をはじめる」をクリック → /play
  await page.getByRole('link', { name: '学習をはじめる' }).click();
  await page.waitForURL('/play');

  // 6. 「E2E: 2+3=?」が表示されていることを確認
  await expect(page.getByText('E2E: 2+3=?')).toBeVisible();

  // 7. 「5」ボタンをクリック（正解、インデックス1）
  await page.getByRole('button', { name: '5' }).first().click();

  // 8. 「◯」と「+1 pt」表示を確認
  await expect(page.getByText('◯')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('+1 pt')).toBeVisible();

  // 9. 「ホーム」ボタンをクリック → / に戻る
  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.waitForURL('/');

  // 10. 「1 pt」表示を確認
  await expect(page.getByText('1 pt')).toBeVisible();
});
