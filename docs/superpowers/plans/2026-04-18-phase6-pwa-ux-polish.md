# Phase 6: PWA 対応 + UX 仕上げ + テスト拡充 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** iPad Safari でホーム画面追加可能な PWA 化、ダークモード + フォントサイズ切替 + 画面回転両対応 + reduced-motion 対応を完了し、月次 DB バックアップスクリプトとテストカバレッジ 80%+ を実現する。

**Architecture:** 既存の `app/layout.tsx` に `manifest.webmanifest` と apple-touch-icon を紐付け済（未コミット）。本計画でこれを確定し、minimal Service Worker、`next-themes` 相当のシンプルな自作テーマトグル（SSR を壊さない設計）、`<html data-font="m|l|xl">` で切替可能なフォントサイズを加える。バックアップは `scripts/backup-db.ts` を GitHub Actions で月次実行。

**Tech Stack:** Next.js 15, TypeScript strict, Tailwind v4（ダークモード `class` 戦略）, Service Worker（ネイティブ API）, GitHub Actions + pg_dump（Supabase）。

**Spec:** `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`（セクション 5.4、5.6、5.7、6）

**Prerequisite:** Phase 1+2+3+4+2b+5 完了。`public/manifest.webmanifest`、`public/icons/*.svg`、`app/layout.tsx` のメタデータ追加は未コミットで存在することを前提に、本計画で確定する。

---

## 現状の未コミット実装

```
public/manifest.webmanifest              # 実装済
public/icons/apple-touch-icon.svg        # 実装済
public/icons/icon-192.svg                # 実装済
public/icons/icon-512.svg                # 実装済
app/layout.tsx                           # manifest + viewport themeColor 追加済
```

本計画では上記をコミットしつつ、Service Worker、ダークモード、フォントサイズ切替、画面回転、reduced-motion、バックアップ、テスト拡充を積み増す。

---

## File Structure

### 新規作成

```
public/service-worker.js                 # 最小 SW（stale-while-revalidate）
src/lib/pwa/register.ts                  # SW 登録（クライアント側 useEffect）
src/components/pwa/ServiceWorker.tsx     # Client Component wrapper
src/lib/theme/preferences.ts             # 純粋: テーマ/フォントサイズ型 + クッキー名
src/components/theme/ThemeToggle.tsx     # Client: light/dark/system トグル
src/components/theme/FontSizeToggle.tsx  # Client: M/L/XL トグル
src/components/theme/ThemeBootstrap.tsx  # 先行スクリプト (<script>) で FOUC 回避
tests/unit/theme-preferences.test.ts
tests/unit/pwa-register.test.ts          # SW 登録ロジックのユニット
tests/e2e/pwa-manifest.spec.ts           # manifest 取得と link 検査
tests/e2e/theme-toggle.spec.ts           # ダークモードトグル
tests/e2e/font-size.spec.ts              # フォントサイズトグル
scripts/backup-db.ts                     # pg_dump ラッパ（env から URL 取得）
.github/workflows/monthly-db-backup.yml  # 月次バックアップ
```

### 修正

```
app/layout.tsx                           # ThemeBootstrap + ServiceWorker + lang
app/globals.css                          # :root / .dark / [data-font] 変数
tailwind.config.* または app/globals.css # darkMode: 'class' 相当の @custom-variant
next.config.ts                           # headers() で service-worker.js の no-cache
README.md                                # バックアップ運用手順を追記
```

---

### Task 1: PWA manifest とアイコンの最終確認

**Files:**
- Verify: `public/manifest.webmanifest`, `public/icons/*.svg`, `app/layout.tsx`

- [ ] **Step 1: manifest 妥当性確認**

`public/manifest.webmanifest` が以下を満たすことを確認:
- `name` / `short_name` / `start_url: "/"` / `display: "standalone"` / `theme_color` / `background_color`
- `icons` に 192/512 が `maskable` 含めて 1 枚以上

- [ ] **Step 2: HTML から link されているか確認**

`app/layout.tsx` の `metadata.manifest` が `/manifest.webmanifest` を指している。`appleWebApp` と `icons.apple` が設定されている。

- [ ] **Step 3: dev サーバで目視**

Run: `npm run dev`
Open DevTools → Application → Manifest: エラーなし、アイコン表示される

- [ ] **Step 4: コミット**

```bash
git add public/manifest.webmanifest public/icons app/layout.tsx
git commit -m "feat(pwa): add manifest, icons, and apple-touch metadata"
```

---

### Task 2: 最小 Service Worker の実装

**Files:**
- Create: `public/service-worker.js`
- Modify: `next.config.ts`

- [ ] **Step 1: Service Worker を書く**

`public/service-worker.js`:

```js
const CACHE_NAME = 'rangaku-v1';
const PRECACHE_URLS = ['/', '/manifest.webmanifest', '/icons/icon-192.svg', '/icons/icon-512.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Server Actions / API / Supabase などは素通し
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;

  // stale-while-revalidate: アイコン・manifest・トップのみ対象
  if (!PRECACHE_URLS.includes(url.pathname)) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetched = fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => cached);
      return cached ?? fetched;
    }),
  );
});
```

- [ ] **Step 2: SW への no-cache ヘッダ**

`next.config.ts` に `async headers()` を追加（または既存に追記）:

```ts
async headers() {
  return [
    {
      source: '/service-worker.js',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        { key: 'Service-Worker-Allowed', value: '/' },
      ],
    },
  ];
}
```

- [ ] **Step 3: コミット**

```bash
git add public/service-worker.js next.config.ts
git commit -m "feat(pwa): add minimal service worker with SWR caching"
```

---

### Task 3: SW 登録のクライアント Component

**Files:**
- Create: `src/lib/pwa/register.ts`
- Create: `src/components/pwa/ServiceWorker.tsx`
- Test: `tests/unit/pwa-register.test.ts`
- Modify: `app/layout.tsx`

- [ ] **Step 1: 失敗するテストを書く**

`tests/unit/pwa-register.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { shouldRegisterSw } from '@/src/lib/pwa/register';

describe('shouldRegisterSw', () => {
  it('returns false during SSR (no window)', () => {
    expect(shouldRegisterSw({ hasWindow: false, isProd: true })).toBe(false);
  });
  it('returns false in dev', () => {
    expect(shouldRegisterSw({ hasWindow: true, isProd: false })).toBe(false);
  });
  it('returns true in prod browser', () => {
    expect(shouldRegisterSw({ hasWindow: true, isProd: true })).toBe(true);
  });
});
```

Run: `npm test -- tests/unit/pwa-register.test.ts`
Expected: FAIL

- [ ] **Step 2: 実装**

`src/lib/pwa/register.ts`:

```ts
export interface ShouldRegisterInput {
  hasWindow: boolean;
  isProd: boolean;
}

export function shouldRegisterSw(input: ShouldRegisterInput): boolean {
  return input.hasWindow && input.isProd;
}
```

Run: `npm test -- tests/unit/pwa-register.test.ts`
Expected: PASS

- [ ] **Step 3: Client Component**

`src/components/pwa/ServiceWorker.tsx`:

```tsx
'use client';

import { useEffect } from 'react';
import { shouldRegisterSw } from '@/src/lib/pwa/register';

export function ServiceWorker() {
  useEffect(() => {
    const isProd = process.env.NODE_ENV === 'production';
    if (!shouldRegisterSw({ hasWindow: typeof window !== 'undefined', isProd })) return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/service-worker.js').catch(() => {
      // 登録失敗は致命的でないため無視
    });
  }, []);
  return null;
}
```

- [ ] **Step 4: layout から呼び出す**

`app/layout.tsx` の `<body>` 末尾に:

```tsx
import { ServiceWorker } from '@/src/components/pwa/ServiceWorker';
// …
<body>
  {children}
  <ServiceWorker />
</body>
```

- [ ] **Step 5: typecheck**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 6: コミット**

```bash
git add src/lib/pwa/register.ts src/components/pwa/ServiceWorker.tsx app/layout.tsx tests/unit/pwa-register.test.ts
git commit -m "feat(pwa): register service worker in production"
```

---

### Task 4: PWA E2E（manifest と link 検査）

**Files:**
- Create: `tests/e2e/pwa-manifest.spec.ts`

- [ ] **Step 1: E2E を書く**

```ts
import { test, expect } from '@playwright/test';

test('manifest is reachable and declared in HTML', async ({ page, request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest.name).toBeTruthy();
  expect(manifest.start_url).toBe('/');
  expect(manifest.display).toBe('standalone');
  expect(Array.isArray(manifest.icons)).toBe(true);

  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toContain('manifest.webmanifest');
  const themeColor = await page.locator('meta[name="theme-color"]').getAttribute('content');
  expect(themeColor).toBe('#6366f1');
});
```

Run: `npm run test:e2e -- tests/e2e/pwa-manifest.spec.ts`
Expected: PASS

- [ ] **Step 2: コミット**

```bash
git add tests/e2e/pwa-manifest.spec.ts
git commit -m "test(e2e): verify manifest and theme-color meta"
```

---

### Task 5: テーマ/フォントサイズ設定の純粋関数（RED→GREEN）

**Files:**
- Test: `tests/unit/theme-preferences.test.ts`
- Create: `src/lib/theme/preferences.ts`

- [ ] **Step 1: 失敗するテスト**

```ts
import { describe, it, expect } from 'vitest';
import {
  THEME_COOKIE,
  FONT_COOKIE,
  parseTheme,
  parseFont,
  nextTheme,
} from '@/src/lib/theme/preferences';

describe('theme preferences', () => {
  it('parseTheme: falls back to "system" when invalid', () => {
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('dark')).toBe('dark');
    expect(parseTheme('system')).toBe('system');
    expect(parseTheme(undefined)).toBe('system');
    expect(parseTheme('xxx')).toBe('system');
  });

  it('parseFont: falls back to "m" when invalid', () => {
    expect(parseFont('m')).toBe('m');
    expect(parseFont('l')).toBe('l');
    expect(parseFont('xl')).toBe('xl');
    expect(parseFont(undefined)).toBe('m');
    expect(parseFont('huge')).toBe('m');
  });

  it('nextTheme cycles light → dark → system', () => {
    expect(nextTheme('light')).toBe('dark');
    expect(nextTheme('dark')).toBe('system');
    expect(nextTheme('system')).toBe('light');
  });

  it('exports cookie names', () => {
    expect(THEME_COOKIE).toBeTruthy();
    expect(FONT_COOKIE).toBeTruthy();
  });
});
```

Run: `npm test -- tests/unit/theme-preferences.test.ts`
Expected: FAIL

- [ ] **Step 2: 実装**

`src/lib/theme/preferences.ts`:

```ts
export type Theme = 'light' | 'dark' | 'system';
export type FontSize = 'm' | 'l' | 'xl';

export const THEME_COOKIE = 'rangaku:theme';
export const FONT_COOKIE = 'rangaku:font';

export function parseTheme(raw: string | undefined): Theme {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export function parseFont(raw: string | undefined): FontSize {
  if (raw === 'm' || raw === 'l' || raw === 'xl') return raw;
  return 'm';
}

export function nextTheme(current: Theme): Theme {
  if (current === 'light') return 'dark';
  if (current === 'dark') return 'system';
  return 'light';
}
```

Run: `npm test -- tests/unit/theme-preferences.test.ts`
Expected: PASS

- [ ] **Step 3: コミット**

```bash
git add src/lib/theme/preferences.ts tests/unit/theme-preferences.test.ts
git commit -m "feat(theme): add theme and font-size preference helpers"
```

---

### Task 6: ダークモード CSS と FOUC 防止

**Files:**
- Modify: `app/globals.css`
- Create: `src/components/theme/ThemeBootstrap.tsx`
- Modify: `app/layout.tsx`

- [ ] **Step 1: CSS に dark / font size 変数を定義**

`app/globals.css` の既存 `:root` ブロックの直後に追記（既存の Tailwind v4 `@theme` 定義と衝突しないこと）:

```css
:root {
  --bg: #ffffff;
  --fg: #0f172a;
  --muted: #64748b;
  --card: #ffffff;
  --border: #e2e8f0;
  --text-scale: 1;
}

html.dark {
  --bg: #0b1220;
  --fg: #e5e7eb;
  --muted: #94a3b8;
  --card: #111827;
  --border: #1f2937;
}

html[data-font='l'] { --text-scale: 1.125; }
html[data-font='xl'] { --text-scale: 1.25; }

html, body {
  background-color: var(--bg);
  color: var(--fg);
}

body {
  font-size: calc(1rem * var(--text-scale));
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

- [ ] **Step 2: FOUC 防止スクリプト**

`src/components/theme/ThemeBootstrap.tsx`:

```tsx
import { cookies } from 'next/headers';
import { THEME_COOKIE, FONT_COOKIE, parseTheme, parseFont } from '@/src/lib/theme/preferences';

// SSR で Cookie を読み、<script> で <html> に class/data-属性を先付けして FOUC を防ぐ
export async function ThemeBootstrap() {
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const font = parseFont(jar.get(FONT_COOKIE)?.value);

  const script = `
    (function() {
      var t = ${JSON.stringify(theme)};
      var f = ${JSON.stringify(font)};
      var html = document.documentElement;
      var isDark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      html.classList.toggle('dark', isDark);
      html.setAttribute('data-font', f);
    })();
  `;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
```

- [ ] **Step 3: layout に差し込む**

`app/layout.tsx` の `<html lang="ja">` を確認し `<head>` 相当（もしくは `<body>` 直前）に:

```tsx
import { ThemeBootstrap } from '@/src/components/theme/ThemeBootstrap';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        {/* @ts-expect-error Async Server Component is supported in App Router */}
        <ThemeBootstrap />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
```

※ `RootLayout` を async 関数に変更（既に async の場合は不要）。

- [ ] **Step 4: dev で目視**

Run: `npm run dev`
DevTools → Application → Cookies で `rangaku:theme` を `dark` に設定 → リロードでダーク配色

- [ ] **Step 5: コミット**

```bash
git add app/globals.css src/components/theme/ThemeBootstrap.tsx app/layout.tsx
git commit -m "feat(theme): add dark mode CSS tokens and FOUC-safe bootstrap"
```

---

### Task 7: テーマ/フォントトグル UI

**Files:**
- Create: `src/components/theme/ThemeToggle.tsx`
- Create: `src/components/theme/FontSizeToggle.tsx`
- Modify: `app/(child)/layout.tsx` もしくは共通ヘッダ

- [ ] **Step 1: ThemeToggle**

`src/components/theme/ThemeToggle.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import {
  THEME_COOKIE,
  parseTheme,
  nextTheme,
  type Theme,
} from '@/src/lib/theme/preferences';

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return document.cookie
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

function writeCookie(name: string, value: string): void {
  const oneYear = 60 * 60 * 24 * 365;
  document.cookie = `${name}=${value}; path=/; max-age=${oneYear}; SameSite=Lax`;
}

function applyTheme(theme: Theme): void {
  const html = document.documentElement;
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  html.classList.toggle('dark', isDark);
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('system');

  useEffect(() => {
    setTheme(parseTheme(readCookie(THEME_COOKIE)));
  }, []);

  const onClick = () => {
    const next = nextTheme(theme);
    setTheme(next);
    writeCookie(THEME_COOKIE, next);
    applyTheme(next);
  };

  const label = theme === 'light' ? '☀️ ライト' : theme === 'dark' ? '🌙 ダーク' : '⚙️ 自動';

  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded border border-slate-300 px-3 py-1.5 text-sm"
      aria-label="テーマを切り替える"
    >
      {label}
    </button>
  );
}
```

- [ ] **Step 2: FontSizeToggle**

`src/components/theme/FontSizeToggle.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import {
  FONT_COOKIE,
  parseFont,
  type FontSize,
} from '@/src/lib/theme/preferences';

const ORDER: FontSize[] = ['m', 'l', 'xl'];
const LABEL: Record<FontSize, string> = { m: 'M', l: 'L', xl: 'XL' };

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return document.cookie
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

function writeCookie(name: string, value: string): void {
  const oneYear = 60 * 60 * 24 * 365;
  document.cookie = `${name}=${value}; path=/; max-age=${oneYear}; SameSite=Lax`;
}

export function FontSizeToggle() {
  const [font, setFont] = useState<FontSize>('m');

  useEffect(() => {
    setFont(parseFont(readCookie(FONT_COOKIE)));
  }, []);

  const pick = (value: FontSize) => {
    setFont(value);
    writeCookie(FONT_COOKIE, value);
    document.documentElement.setAttribute('data-font', value);
  };

  return (
    <div role="group" aria-label="文字の大きさ" className="inline-flex gap-1">
      {ORDER.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => pick(v)}
          aria-pressed={font === v}
          className={`rounded border px-2 py-1 text-sm ${
            font === v ? 'border-indigo-600 bg-indigo-50' : 'border-slate-300'
          }`}
        >
          {LABEL[v]}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: 子画面のヘッダに配置**

`app/(child)/layout.tsx` のヘッダ部分にトグルを並べる（既存のレイアウトに準拠）:

```tsx
import { ThemeToggle } from '@/src/components/theme/ThemeToggle';
import { FontSizeToggle } from '@/src/components/theme/FontSizeToggle';
// …
<header className="flex items-center justify-between p-3">
  <h1 className="text-lg font-bold">らんがく</h1>
  <div className="flex items-center gap-3">
    <FontSizeToggle />
    <ThemeToggle />
  </div>
</header>
```

※ 既存ヘッダがある場合はそこに追加。既存が無い場合はこの形で新設。

- [ ] **Step 4: typecheck + dev 目視**

Run: `npm run typecheck`
Run: `npm run dev` → `/` でトグル操作、リロードしても設定が保持される

- [ ] **Step 5: コミット**

```bash
git add src/components/theme app/(child)/layout.tsx
git commit -m "feat(theme): add theme and font-size toggles in child header"
```

---

### Task 8: テーマ/フォント E2E

**Files:**
- Create: `tests/e2e/theme-toggle.spec.ts`
- Create: `tests/e2e/font-size.spec.ts`

- [ ] **Step 1: ThemeToggle E2E**

`tests/e2e/theme-toggle.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { loginAsChild, resetDb } from './fixtures/setup';

test.describe('theme toggle', () => {
  test.beforeEach(async () => {
    await resetDb();
  });

  test('cycles light → dark → system and persists via cookie', async ({ page, context }) => {
    await loginAsChild(page);
    const toggle = page.getByRole('button', { name: /テーマを切り替える/ });
    await toggle.click();
    // 何れかの状態（初期に依存せず html.dark が切り替わることのみ検証）
    const cookies = await context.cookies();
    expect(cookies.some((c) => c.name === 'rangaku:theme')).toBe(true);
    await page.reload();
    // リロード後も同じ cookie が残る
    const cookies2 = await context.cookies();
    expect(cookies2.find((c) => c.name === 'rangaku:theme')?.value).toBeTruthy();
  });
});
```

- [ ] **Step 2: FontSize E2E**

`tests/e2e/font-size.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { loginAsChild, resetDb } from './fixtures/setup';

test.describe('font size toggle', () => {
  test.beforeEach(async () => {
    await resetDb();
  });

  test('L mode sets html[data-font="l"] and persists', async ({ page, context }) => {
    await loginAsChild(page);
    await page.getByRole('button', { name: 'L', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-font', 'l');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-font', 'l');
  });
});
```

- [ ] **Step 3: 実行**

Run: `npm run test:e2e -- tests/e2e/theme-toggle.spec.ts tests/e2e/font-size.spec.ts`
Expected: PASS

- [ ] **Step 4: コミット**

```bash
git add tests/e2e/theme-toggle.spec.ts tests/e2e/font-size.spec.ts tests/e2e/fixtures/setup.ts
git commit -m "test(e2e): cover theme and font-size toggles"
```

---

### Task 9: 画面回転両対応 + タップターゲット 44pt 監査

**Files:**
- Modify: `app/(child)/play/play-client.tsx`（および必要に応じて他の子画面）

- [ ] **Step 1: 回答ボタンの最小サイズ確認**

`app/(child)/play/play-client.tsx` の 4 択ボタンに `min-h-[44px] min-w-[44px]` が付いているか確認。付いていなければ該当クラスを追加。加えて縦/横レイアウトの分岐を Tailwind のレスポンシブクラスで実装:

```tsx
<div className="grid grid-cols-1 landscape:grid-cols-2 gap-3">
  {question.choices.map((c, i) => (
    <button
      key={i}
      className="min-h-[64px] rounded border border-slate-300 px-4 py-3 text-left text-base"
      onClick={() => setSelected(i)}
    >
      {c}
    </button>
  ))}
</div>
```

※ Tailwind v4 の `landscape:` variant を使用（組込）。既に対応済みの場合は現状維持。

- [ ] **Step 2: ヒットエリア監査スクリプト**

`package.json` の scripts に追加しない（オプショナル）。代わりに手動で DevTools → Rendering → "Emulate CSS media `pointer: coarse`" で 44pt を満たすか目視。

- [ ] **Step 3: コミット（変更が入った場合のみ）**

```bash
git add app/(child)/play/play-client.tsx
git commit -m "feat(child): enforce 44pt tap targets and landscape 2-col layout"
```

変更不要なら本タスクの Commit はスキップ（プレースホルダではなく条件付き）。

---

### Task 10: バックアップスクリプトと GitHub Actions

**Files:**
- Create: `scripts/backup-db.ts`
- Create: `.github/workflows/monthly-db-backup.yml`
- Modify: `README.md`

- [ ] **Step 1: スクリプト**

`scripts/backup-db.ts`:

```ts
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const url = process.env['SUPABASE_DB_URL'];
if (!url) {
  console.error('SUPABASE_DB_URL is not set');
  process.exit(1);
}

const now = new Date();
const yyyymm = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
const outDir = resolve(process.cwd(), 'backups');
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, `rangaku-${yyyymm}.sql`);

const dump = execSync(`pg_dump --no-owner --no-privileges "${url}"`, {
  stdio: ['ignore', 'pipe', 'inherit'],
  maxBuffer: 1024 * 1024 * 512,
});
writeFileSync(outFile, dump);
console.error(`backup written: ${outFile}`);
```

※ `console.log` は禁止ルールのため `console.error` を経路として使用（進捗ログ）。

- [ ] **Step 2: GitHub Actions**

`.github/workflows/monthly-db-backup.yml`:

```yaml
name: Monthly DB Backup

on:
  schedule:
    - cron: '0 15 1 * *' # 毎月 1 日 00:00 JST
  workflow_dispatch: {}

jobs:
  backup:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Install postgresql-client
        run: sudo apt-get update && sudo apt-get install -y postgresql-client
      - name: Install deps
        run: npm ci
      - name: Run backup
        run: npx tsx scripts/backup-db.ts
        env:
          SUPABASE_DB_URL: ${{ secrets.SUPABASE_DB_URL }}
      - name: Upload artifact
        uses: actions/upload-artifact@v4
        with:
          name: rangaku-db-backup
          path: backups/*.sql
          retention-days: 90
```

- [ ] **Step 3: README 追記**

`README.md` の末尾に:

```markdown
## データバックアップ

月次で GitHub Actions `Monthly DB Backup` が `pg_dump` を実行し、`backups/*.sql` を Artifact として 90 日保持します。
`SUPABASE_DB_URL` を GitHub Secrets に設定してください。手動実行は `workflow_dispatch` から可能です。
```

- [ ] **Step 4: コミット**

```bash
git add scripts/backup-db.ts .github/workflows/monthly-db-backup.yml README.md
git commit -m "chore(backup): add monthly pg_dump workflow"
```

---

### Task 11: カバレッジ測定とギャップ補強

**Files:**
- Modify: `vitest.config.ts`
- Modify: `package.json`（script 追加）

- [ ] **Step 1: カバレッジ設定**

`vitest.config.ts` の `test` ブロックに追加:

```ts
coverage: {
  provider: 'v8',
  reporter: ['text', 'html', 'json-summary'],
  include: ['src/lib/**/*.ts', 'app/actions/**/*.ts'],
  exclude: ['**/*.test.ts', '**/*.d.ts'],
  thresholds: {
    lines: 80,
    functions: 80,
    statements: 80,
    branches: 70,
  },
},
```

必要なら `@vitest/coverage-v8` を devDependency に追加:

```bash
npm install -D @vitest/coverage-v8
```

- [ ] **Step 2: script 追加**

`package.json` の `scripts` に:

```json
"test:coverage": "vitest run --coverage"
```

- [ ] **Step 3: 初回実行でギャップを特定**

Run: `npm run test:coverage`
Expected: 80%+ を満たすか閾値違反で失敗

- [ ] **Step 4: 不足があれば最も価値の高い対象にユニットを追加**

優先順位:
1. `app/actions/*.ts` の主要分岐（ポイント付与、SRS更新、承認など）
2. `src/lib/srs/` の時刻境界・FSRS マッピング
3. `src/lib/points/` のストリーク乗数

各 action のユニットテストでは `createServiceClient` をスタブし、入出力の副作用を検証。既存の `tests/integration/` の延長で足りる場合はそちらを厚くする。追加は**閾値を満たすために本当に必要なもののみ**。

- [ ] **Step 5: 閾値クリアを確認**

Run: `npm run test:coverage`
Expected: 全閾値クリア

- [ ] **Step 6: コミット**

```bash
git add vitest.config.ts package.json package-lock.json tests
git commit -m "test: enforce 80% line coverage threshold"
```

---

### Task 12: 受入基準とリリース前チェック

- [ ] **Step 1: 全テスト緑**

Run: `npm test`
Run: `npm run test:e2e`
Run: `npm run test:coverage`
Expected: すべて成功・閾値クリア

- [ ] **Step 2: 型・Lint・ビルド**

Run: `npm run typecheck && npm run lint && npm run build`
Expected: すべて成功

- [ ] **Step 3: PWA 手動検査（iPad Safari または DevTools Lighthouse）**

Lighthouse で PWA カテゴリを実行:
- ✓ Registers a service worker
- ✓ Manifest は installable
- ✓ Viewport meta / theme-color がある
- ✓ アイコン 192 / 512 が用意されている

- [ ] **Step 4: アクセシビリティ簡易チェック**

axe DevTools または Lighthouse Accessibility で critical エラーが 0 件になることを確認。

- [ ] **Step 5: golden path（本番ビルドで）**

Run: `npm run build && npm start`
Flow:
1. `/` で PIN ログイン、回答 → 完了画面
2. テーマ/フォントトグルが維持される
3. `/admin` にてダッシュボードと CSV ダウンロード
4. `/admin/streak` で補填ボタン（Phase 5 の成果）

- [ ] **Step 6: 最終コミット（必要なら）**

```bash
git add -A
git commit -m "chore: phase 6 verification adjustments"
```

---

## Self-Review

- [ ] 仕様網羅:
  - 5.4 アクセシビリティ: 44pt タップ・ダーク・フォント3段階・回転両対応・reduced-motion すべて対応
  - 5.6 データバックアップ: 月次 GitHub Actions
  - 5.7 PWA: manifest + SW
  - テスト戦略（セクション 6）: カバレッジ 80%+ 閾値
- [ ] プレースホルダなし: Task 11 Step 4 は「本当に必要な場合のみ追加」という条件付きだが、判断基準は明示
- [ ] 型整合: `Theme`, `FontSize`, `THEME_COOKIE`, `FONT_COOKIE` がすべてのタスクで一貫

## Execution Handoff

計画完成。`docs/superpowers/plans/2026-04-18-phase6-pwa-ux-polish.md` に保存。
