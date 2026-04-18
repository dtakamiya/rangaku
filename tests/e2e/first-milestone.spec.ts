import { test, expect } from '@playwright/test';
import { resetForE2E } from './fixtures/setup';

test.beforeEach(async () => {
  await resetForE2E();
});

test('子供がPINでログインし、1問回答してミッション完遂する', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name="pin"]', '1234');
  await page.click('button[type="submit"]');

  await expect(page).toHaveURL('/');
  await expect(page.getByText('0 pt')).toBeVisible();

  await page.getByRole('link', { name: /学習をはじめる/ }).click();
  await expect(page).toHaveURL('/play');

  await expect(page.getByText('E2E: 2+3=?')).toBeVisible();
  await page.getByRole('button', { name: '5' }).click();

  // 在庫1問なのでこの回答でミッション完遂、自動的に完了画面へ遷移する
  await expect(page).toHaveURL('/play/complete', { timeout: 10_000 });
  await expect(page.getByText('今日のぶんおわった！')).toBeVisible();

  // 正解1pt + ミッションボーナス10pt = 11pt を確認
  await expect(page.getByText('+1 pt')).toBeVisible();
  await expect(page.getByText('+10 pt')).toBeVisible();
  await expect(page.getByText('+11 pt')).toBeVisible();

  await page.getByRole('link', { name: 'ホーム' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('11 pt')).toBeVisible();
  await expect(page.getByText('🔥 1日')).toBeVisible();
});
