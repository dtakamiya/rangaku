# Phase 5: 親ダッシュボード + CSV エクスポート 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 親ダッシュボードの3ビュー（苦手分野ワースト5 / 学習量30日折れ線 / コンテンツ在庫ヒートマップ）と全データ CSV エクスポートをテスト付きで確定、加えて「親のストリーク補填（月1回）」機能を追加する。

**Architecture:** 既存 `/admin` Server Component に集計ロジックを集約し、大きな集計は純粋関数に抽出して Vitest でカバーする。CSV は `/admin/export` の Route Handler で生成し、`Content-Disposition: attachment` で配布。ストリーク補填は Server Action + 月1回制限ロジック（純粋関数）で実装。

**Tech Stack:** Next.js 15 (Route Handlers + Server Components), TypeScript strict, Supabase, Zod, Vitest, Playwright。

**Spec:** `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`（セクション 4.6、4.7、5.6）

**Prerequisite:** Phase 1+2+3+4 および Phase 2b 完了。ダッシュボードの未コミット実装（`app/admin/(protected)/page.tsx` 全面改修）と CSV エクスポート（`app/admin/(protected)/export/route.ts`）が作業ツリーに存在することを前提に、整合性とテストを確定する。

---

## 現状の未コミット実装

```
app/admin/(protected)/page.tsx       # 3ビュー（苦手・学習量・在庫）実装済
app/admin/(protected)/export/route.ts # CSV 2本（questions/answer_records）実装済
```

本計画では上記を **純粋関数に分割してテスト**し、**E2E** を追加、そして **ストリーク補填**を新規実装する。

---

## File Structure

### 新規作成

```
src/lib/admin/weakTopics.ts             # 純粋: 苦手トピックワースト抽出
src/lib/admin/dailyBuckets.ts           # 純粋: 30日分の日次バケット
src/lib/admin/inventoryHeat.ts          # 純粋: 科目×トピック in 在庫
src/lib/admin/csv.ts                    # 純粋: csvEscape + toCsv
src/lib/streak/refill.ts                # 純粋: 月1回補填の可否判定
app/actions/streak.ts                   # Server Action: refillStreak
app/admin/(protected)/streak/
├─ page.tsx                              # 補填画面
└─ refill-button.tsx                     # Client Component
tests/unit/admin-weak-topics.test.ts
tests/unit/admin-daily-buckets.test.ts
tests/unit/admin-inventory-heat.test.ts
tests/unit/admin-csv.test.ts
tests/unit/streak-refill.test.ts
tests/e2e/parent-dashboard.spec.ts      # 3ビュー + CSV ダウンロード
tests/e2e/streak-refill.spec.ts         # 補填フロー
```

### 修正

```
app/admin/(protected)/page.tsx          # 集計ロジックを純粋関数に置き換え
app/admin/(protected)/export/route.ts   # csv helper を純粋関数に置き換え
app/admin/(protected)/layout.tsx        # 「ストリーク補填」リンク追加
supabase/migrations/20260418000003_streak_refill.sql  # refill_log テーブル
```

---

## データモデル追加

```sql
-- 親による手動ストリーク補填ログ（月1回制限の裏付け）
create table streak_refill_log (
  id uuid primary key default gen_random_uuid(),
  refilled_at timestamptz not null default now(),
  note text
);
create index streak_refill_log_refilled_at_idx on streak_refill_log(refilled_at desc);
```

補填操作の副作用:
1. `streak_refill_log` へ INSERT
2. `streaks.current_days` を +1
3. `streaks.last_completed_date` を前日（JST基準）に設定

月1回制限は `streak_refill_log` の最新 `refilled_at` が今月か？で判定する純粋関数で行う。

---

### Task 1: weakTopics 純粋関数（RED→GREEN）

**Files:**
- Test: `tests/unit/admin-weak-topics.test.ts`
- Create: `src/lib/admin/weakTopics.ts`

- [ ] **Step 1: 失敗するテストを書く**

```ts
import { describe, it, expect } from 'vitest';
import { extractWeakTopics, type AnswerRow } from '@/src/lib/admin/weakTopics';

describe('extractWeakTopics', () => {
  const row = (topicId: string, topicName: string, subjectName: string, correct: boolean): AnswerRow => ({
    is_correct: correct,
    questions: { topics: { id: topicId, name: topicName, subjects: { name: subjectName } } },
  });

  it('returns empty when no rows', () => {
    expect(extractWeakTopics([], 3, 5)).toEqual([]);
  });

  it('filters topics with fewer than minTotal answers', () => {
    const rows: AnswerRow[] = [
      row('t1','T1','S1',false),
      row('t1','T1','S1',false),
      row('t2','T2','S1',false),
      row('t2','T2','S1',false),
      row('t2','T2','S1',false),
    ];
    const result = extractWeakTopics(rows, 3, 5);
    expect(result.map((r) => r.topicId)).toEqual(['t2']);
  });

  it('sorts ascending by accuracy then caps to limit', () => {
    const rows: AnswerRow[] = [
      row('a','A','S',false), row('a','A','S',false), row('a','A','S',true),   // 33%
      row('b','B','S',false), row('b','B','S',true), row('b','B','S',true),   // 67%
      row('c','C','S',true), row('c','C','S',true), row('c','C','S',true),    // 100%
    ];
    const result = extractWeakTopics(rows, 3, 2);
    expect(result.map((r) => r.topicId)).toEqual(['a','b']);
    expect(result[0].rate).toBeCloseTo(1 / 3);
  });

  it('ignores rows without topic information', () => {
    const rows: AnswerRow[] = [
      { is_correct: false, questions: null },
      { is_correct: true, questions: { topics: null } },
      row('t','T','S',false),
      row('t','T','S',false),
      row('t','T','S',false),
    ];
    const result = extractWeakTopics(rows, 3, 5);
    expect(result).toHaveLength(1);
  });
});
```

Run: `npm test -- tests/unit/admin-weak-topics.test.ts`
Expected: FAIL（未実装）

- [ ] **Step 2: 実装**

`src/lib/admin/weakTopics.ts`:

```ts
export interface AnswerRow {
  is_correct: boolean;
  questions: {
    topics: {
      id: string;
      name: string;
      subjects: { name: string } | null;
    } | null;
  } | null;
}

export interface WeakTopic {
  topicId: string;
  topicName: string;
  subjectName: string;
  total: number;
  correct: number;
  rate: number;
}

export function extractWeakTopics(rows: AnswerRow[], minTotal: number, limit: number): WeakTopic[] {
  const stats = new Map<string, WeakTopic>();
  for (const row of rows) {
    const topic = row.questions?.topics;
    if (!topic) continue;
    const prev = stats.get(topic.id) ?? {
      topicId: topic.id,
      topicName: topic.name,
      subjectName: topic.subjects?.name ?? '—',
      total: 0,
      correct: 0,
      rate: 0,
    };
    const next: WeakTopic = {
      ...prev,
      total: prev.total + 1,
      correct: prev.correct + (row.is_correct ? 1 : 0),
    };
    stats.set(topic.id, { ...next, rate: next.correct / next.total });
  }
  return Array.from(stats.values())
    .filter((t) => t.total >= minTotal)
    .sort((a, b) => a.rate - b.rate)
    .slice(0, limit);
}
```

Run: `npm test -- tests/unit/admin-weak-topics.test.ts`
Expected: 全 PASS

- [ ] **Step 3: コミット**

```bash
git add src/lib/admin/weakTopics.ts tests/unit/admin-weak-topics.test.ts
git commit -m "feat(admin): extract weak-topics ranking to pure helper"
```

---

### Task 2: dailyBuckets 純粋関数（RED→GREEN）

**Files:**
- Test: `tests/unit/admin-daily-buckets.test.ts`
- Create: `src/lib/admin/dailyBuckets.ts`

- [ ] **Step 1: 失敗するテストを書く**

```ts
import { describe, it, expect } from 'vitest';
import { buildDailyBuckets } from '@/src/lib/admin/dailyBuckets';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('buildDailyBuckets', () => {
  it('creates N empty buckets in JST date order', () => {
    const now = Date.UTC(2026, 3, 18, 10, 0, 0); // 2026-04-18T10:00Z = JST 19:00
    const result = buildDailyBuckets([], now, 3);
    expect(result).toHaveLength(3);
    expect(result[result.length - 1].date).toBe('2026-04-18');
    expect(result[0].date).toBe('2026-04-16');
    for (const b of result) {
      expect(b.answered).toBe(0);
      expect(b.correct).toBe(0);
    }
  });

  it('aggregates answered and correct counts per JST date', () => {
    const base = Date.UTC(2026, 3, 18, 10, 0, 0);
    const rows = [
      { answered_at: new Date(base).toISOString(), is_correct: true },
      { answered_at: new Date(base - MS_PER_DAY).toISOString(), is_correct: false },
      { answered_at: new Date(base - MS_PER_DAY).toISOString(), is_correct: true },
    ];
    const result = buildDailyBuckets(rows, base, 3);
    const today = result.find((b) => b.date === '2026-04-18')!;
    const yesterday = result.find((b) => b.date === '2026-04-17')!;
    expect(today.answered).toBe(1);
    expect(today.correct).toBe(1);
    expect(yesterday.answered).toBe(2);
    expect(yesterday.correct).toBe(1);
  });

  it('ignores rows outside the window', () => {
    const base = Date.UTC(2026, 3, 18, 0, 0, 0);
    const rows = [{ answered_at: new Date(base - 40 * MS_PER_DAY).toISOString(), is_correct: true }];
    const result = buildDailyBuckets(rows, base, 30);
    expect(result.reduce((sum, b) => sum + b.answered, 0)).toBe(0);
  });
});
```

Run: `npm test -- tests/unit/admin-daily-buckets.test.ts`
Expected: FAIL

- [ ] **Step 2: 実装**

`src/lib/admin/dailyBuckets.ts`:

```ts
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface DailyBucket {
  date: string;
  answered: number;
  correct: number;
}

export interface AnswerRow {
  answered_at: string;
  is_correct: boolean;
}

function jstDateString(epochMs: number): string {
  const d = new Date(epochMs + JST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildDailyBuckets(rows: AnswerRow[], nowMs: number, days: number): DailyBucket[] {
  const map = new Map<string, DailyBucket>();
  for (let i = days - 1; i >= 0; i--) {
    const key = jstDateString(nowMs - i * MS_PER_DAY);
    map.set(key, { date: key, answered: 0, correct: 0 });
  }
  for (const row of rows) {
    const key = jstDateString(new Date(row.answered_at).getTime());
    const bucket = map.get(key);
    if (!bucket) continue;
    map.set(key, {
      ...bucket,
      answered: bucket.answered + 1,
      correct: bucket.correct + (row.is_correct ? 1 : 0),
    });
  }
  return Array.from(map.values());
}
```

Run: `npm test -- tests/unit/admin-daily-buckets.test.ts`
Expected: 全 PASS

- [ ] **Step 3: コミット**

```bash
git add src/lib/admin/dailyBuckets.ts tests/unit/admin-daily-buckets.test.ts
git commit -m "feat(admin): extract daily activity buckets to pure helper"
```

---

### Task 3: inventoryHeat 純粋関数（RED→GREEN）

**Files:**
- Test: `tests/unit/admin-inventory-heat.test.ts`
- Create: `src/lib/admin/inventoryHeat.ts`

- [ ] **Step 1: 失敗するテストを書く**

```ts
import { describe, it, expect } from 'vitest';
import { buildInventoryHeat, type InventoryRow } from '@/src/lib/admin/inventoryHeat';

describe('buildInventoryHeat', () => {
  const rows: InventoryRow[] = [
    { topics: { id: 't1', name: 'T1', order_idx: 1, subjects: { id: 's1', name: 'S1', order_idx: 1 } } },
    { topics: { id: 't1', name: 'T1', order_idx: 1, subjects: { id: 's1', name: 'S1', order_idx: 1 } } },
    { topics: { id: 't2', name: 'T2', order_idx: 2, subjects: { id: 's1', name: 'S1', order_idx: 1 } } },
    { topics: { id: 't3', name: 'T3', order_idx: 1, subjects: { id: 's2', name: 'S2', order_idx: 2 } } },
  ];

  it('counts questions per topic and preserves order', () => {
    const { cells, subjects } = buildInventoryHeat(rows);
    expect(cells.map((c) => [c.subjectId, c.topicId, c.count])).toEqual([
      ['s1','t1',2],
      ['s1','t2',1],
      ['s2','t3',1],
    ]);
    expect(subjects.map((s) => s.id)).toEqual(['s1','s2']);
  });

  it('ignores rows missing subject or topic', () => {
    const bad: InventoryRow[] = [
      { topics: null },
      { topics: { id: 'x', name: 'X', order_idx: 1, subjects: null } },
    ];
    const { cells } = buildInventoryHeat(bad);
    expect(cells).toEqual([]);
  });

  it('returns empty when no rows', () => {
    const { cells, subjects } = buildInventoryHeat([]);
    expect(cells).toEqual([]);
    expect(subjects).toEqual([]);
  });
});
```

Run: `npm test -- tests/unit/admin-inventory-heat.test.ts`
Expected: FAIL

- [ ] **Step 2: 実装**

`src/lib/admin/inventoryHeat.ts`:

```ts
export interface InventoryRow {
  topics: {
    id: string;
    name: string;
    order_idx: number;
    subjects: { id: string; name: string; order_idx: number } | null;
  } | null;
}

export interface HeatCell {
  subjectId: string;
  subjectName: string;
  subjectOrder: number;
  topicId: string;
  topicName: string;
  topicOrder: number;
  count: number;
}

export interface SubjectRef {
  id: string;
  name: string;
  order: number;
}

export function buildInventoryHeat(rows: InventoryRow[]): {
  cells: HeatCell[];
  subjects: SubjectRef[];
} {
  const cellMap = new Map<string, HeatCell>();
  for (const row of rows) {
    const t = row.topics;
    const s = t?.subjects;
    if (!t || !s) continue;
    const key = `${s.id}:${t.id}`;
    const prev = cellMap.get(key) ?? {
      subjectId: s.id,
      subjectName: s.name,
      subjectOrder: s.order_idx,
      topicId: t.id,
      topicName: t.name,
      topicOrder: t.order_idx,
      count: 0,
    };
    cellMap.set(key, { ...prev, count: prev.count + 1 });
  }
  const cells = Array.from(cellMap.values()).sort((a, b) => {
    if (a.subjectOrder !== b.subjectOrder) return a.subjectOrder - b.subjectOrder;
    return a.topicOrder - b.topicOrder;
  });
  const subjects: SubjectRef[] = [];
  const seen = new Set<string>();
  for (const c of cells) {
    if (seen.has(c.subjectId)) continue;
    seen.add(c.subjectId);
    subjects.push({ id: c.subjectId, name: c.subjectName, order: c.subjectOrder });
  }
  return { cells, subjects };
}
```

Run: `npm test -- tests/unit/admin-inventory-heat.test.ts`
Expected: 全 PASS

- [ ] **Step 3: コミット**

```bash
git add src/lib/admin/inventoryHeat.ts tests/unit/admin-inventory-heat.test.ts
git commit -m "feat(admin): extract inventory heat grid to pure helper"
```

---

### Task 4: ダッシュボードを純粋関数に置き換え

**Files:**
- Modify: `app/admin/(protected)/page.tsx`

- [ ] **Step 1: import 追加**

```ts
import { extractWeakTopics, type AnswerRow as WeakRow } from '@/src/lib/admin/weakTopics';
import { buildDailyBuckets, type AnswerRow as DailyRow } from '@/src/lib/admin/dailyBuckets';
import { buildInventoryHeat, type InventoryRow } from '@/src/lib/admin/inventoryHeat';
```

- [ ] **Step 2: インライン集計を純粋関数呼び出しに置換**

以下のブロックを削除:
- 「`--- (a) 苦手分野: …`」以降のローカル型 `RecentRow` と for ループ
- 「`--- (b) 学習量: …`」の dailyMap ループ
- 「`--- (c) コンテンツ在庫: …`」の cellMap ループ

以下に置換:

```ts
const weakTopics = extractWeakTopics((recent ?? []) as unknown as WeakRow[], 3, 5);
const dailyBuckets = buildDailyBuckets((recent ?? []) as unknown as DailyRow[], now, 30);
const maxAnswered = Math.max(1, ...dailyBuckets.map((b) => b.answered));
const { cells, subjects } = buildInventoryHeat((inventory ?? []) as unknown as InventoryRow[]);
const maxInventory = Math.max(1, ...cells.map((c) => c.count));
```

※ 既存 JSX はそのまま（`weakTopics` / `dailyBuckets` / `cells` / `subjects` / `maxInventory` の shape は同一）。

- [ ] **Step 3: typecheck**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 4: dev サーバで目視確認**

Run: `npm run dev`
Open: `/admin`
Check: 3ビュー が以前と同じく描画される（リグレッションなし）

- [ ] **Step 5: コミット**

```bash
git add app/admin/(protected)/page.tsx
git commit -m "refactor(admin): use pure helpers for dashboard aggregation"
```

---

### Task 5: CSV 純粋関数の抽出

**Files:**
- Create: `src/lib/admin/csv.ts`
- Test: `tests/unit/admin-csv.test.ts`

- [ ] **Step 1: 失敗するテストを書く**

```ts
import { describe, it, expect } from 'vitest';
import { csvEscape, toCsv } from '@/src/lib/admin/csv';

describe('csvEscape', () => {
  it('returns empty for null/undefined', () => {
    expect(csvEscape(null)).toBe('');
    expect(csvEscape(undefined)).toBe('');
  });
  it('passes plain strings through', () => {
    expect(csvEscape('hello')).toBe('hello');
  });
  it('quotes and escapes double quotes', () => {
    expect(csvEscape('a"b')).toBe('"a""b"');
  });
  it('quotes strings with commas and newlines', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('a\nb')).toBe('"a\nb"');
    expect(csvEscape('a\r\nb')).toBe('"a\r\nb"');
  });
  it('serializes non-strings', () => {
    expect(csvEscape(42)).toBe('42');
    expect(csvEscape(true)).toBe('true');
  });
});

describe('toCsv', () => {
  it('joins with CRLF and includes header', () => {
    const csv = toCsv(['a','b'], [[1,2],[3,'x,y']]);
    expect(csv).toBe('a,b\r\n1,2\r\n3,"x,y"');
  });
});
```

Run: `npm test -- tests/unit/admin-csv.test.ts`
Expected: FAIL

- [ ] **Step 2: 実装**

`src/lib/admin/csv.ts`:

```ts
export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = typeof value === 'string' ? value : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(','));
  }
  return lines.join('\r\n');
}
```

Run: `npm test -- tests/unit/admin-csv.test.ts`
Expected: PASS

- [ ] **Step 3: route.ts からインライン関数を削除**

`app/admin/(protected)/export/route.ts` の先頭で import:

```ts
import { csvEscape, toCsv } from '@/src/lib/admin/csv';
```

ファイル内の `function csvEscape` と `function toCsv` の定義を削除（import で置き換え）。

- [ ] **Step 4: typecheck**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 5: コミット**

```bash
git add src/lib/admin/csv.ts tests/unit/admin-csv.test.ts app/admin/(protected)/export/route.ts
git commit -m "refactor(admin): extract CSV helpers to reusable lib"
```

---

### Task 6: CSV エクスポートの E2E テスト

**Files:**
- Create: `tests/e2e/parent-dashboard.spec.ts`

- [ ] **Step 1: E2E テストを書く**

```ts
import { test, expect } from '@playwright/test';
import { loginAsParent, resetDb } from './fixtures/setup';

test.describe('parent dashboard + CSV', () => {
  test.beforeEach(async () => {
    await resetDb();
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
    // Supabase SSR cookie を route ハンドラにも引き継ぐ
    const cookies = await context.cookies();
    const res = await request.get('/admin/export', {
      headers: { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join('; ') },
    });
    expect(res.status()).toBe(200);
    const contentType = res.headers()['content-type'] ?? '';
    expect(contentType).toMatch(/zip|csv|octet-stream/);
  });
});
```

※ `loginAsParent` / `resetDb` が fixture にない場合は、fixture を軽く拡張。既存 E2E `parent-login.spec.ts` の手順を参考にヘルパ化。

- [ ] **Step 2: fixture 拡張（必要なら）**

`tests/e2e/fixtures/setup.ts` を開き、`loginAsParent(page)` が無ければ追加:

```ts
export async function loginAsParent(page: Page): Promise<void> {
  const email = process.env['E2E_PARENT_EMAIL'] ?? 'parent@example.com';
  const password = process.env['E2E_PARENT_PASSWORD'] ?? 'password123';
  await page.goto('/admin/login');
  await page.getByLabel(/メール/).fill(email);
  await page.getByLabel(/パスワード/).fill(password);
  await page.getByRole('button', { name: /ログイン/ }).click();
  await page.waitForURL('**/admin');
}
```

※ 既存 `parent-login.spec.ts` に合わせ、ラベル/ボタン名は現物に合わせて調整。

- [ ] **Step 3: 実行**

Run: `npm run test:e2e -- tests/e2e/parent-dashboard.spec.ts`
Expected: PASS

- [ ] **Step 4: コミット**

```bash
git add tests/e2e/parent-dashboard.spec.ts tests/e2e/fixtures/setup.ts
git commit -m "test(e2e): cover parent dashboard and CSV export"
```

---

### Task 7: ストリーク補填マイグレーション + 型

**Files:**
- Create: `supabase/migrations/20260418000003_streak_refill.sql`

- [ ] **Step 1: マイグレーション作成**

```sql
create table if not exists streak_refill_log (
  id uuid primary key default gen_random_uuid(),
  refilled_at timestamptz not null default now(),
  note text
);

create index if not exists streak_refill_log_refilled_at_idx
  on streak_refill_log(refilled_at desc);

alter table streak_refill_log enable row level security;

-- 書き込みは Server Action (service role) からのみ。読取は親アカウント想定だが
-- 単一利用のため明示 policy を設けない（service role は RLS をバイパス）。
```

- [ ] **Step 2: ローカル適用**

Run: `npx supabase db reset`（もしくは運用手順）
Expected: マイグレーションが成功

- [ ] **Step 3: 型再生成（プロジェクトの規約があれば）**

`src/types/db.ts` を手動で更新、もしくは型生成コマンドを実行。最小限の追加:

```ts
streak_refill_log: {
  Row: { id: string; refilled_at: string; note: string | null };
  Insert: { id?: string; refilled_at?: string; note?: string | null };
  Update: { id?: string; refilled_at?: string; note?: string | null };
};
```

- [ ] **Step 4: コミット**

```bash
git add supabase/migrations/20260418000003_streak_refill.sql src/types/db.ts
git commit -m "feat(streak): add streak_refill_log for monthly parent refill"
```

---

### Task 8: 月1回制限の純粋関数（RED→GREEN）

**Files:**
- Test: `tests/unit/streak-refill.test.ts`
- Create: `src/lib/streak/refill.ts`

- [ ] **Step 1: 失敗するテストを書く**

```ts
import { describe, it, expect } from 'vitest';
import { canRefillThisMonth } from '@/src/lib/streak/refill';

describe('canRefillThisMonth', () => {
  const now = Date.UTC(2026, 3, 18, 10, 0, 0); // 2026-04-18 JST 19:00

  it('allows when no prior refill', () => {
    expect(canRefillThisMonth({ lastRefilledIso: null, nowMs: now })).toEqual({ allowed: true });
  });

  it('allows when last refill is in a previous JST month', () => {
    const prev = Date.UTC(2026, 2, 31, 0, 0, 0);
    expect(canRefillThisMonth({ lastRefilledIso: new Date(prev).toISOString(), nowMs: now }))
      .toEqual({ allowed: true });
  });

  it('denies when last refill is in the same JST month', () => {
    const sameMonth = Date.UTC(2026, 3, 1, 15, 0, 0);
    const result = canRefillThisMonth({ lastRefilledIso: new Date(sameMonth).toISOString(), nowMs: now });
    expect(result.allowed).toBe(false);
  });

  it('respects JST boundary at month end', () => {
    // 2026-03-31T15:00Z は JST では 2026-04-01 00:00 → 4月とみなす
    const boundary = Date.UTC(2026, 2, 31, 15, 30, 0);
    const result = canRefillThisMonth({ lastRefilledIso: new Date(boundary).toISOString(), nowMs: now });
    expect(result.allowed).toBe(false);
  });
});
```

Run: `npm test -- tests/unit/streak-refill.test.ts`
Expected: FAIL

- [ ] **Step 2: 実装**

`src/lib/streak/refill.ts`:

```ts
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function jstYearMonth(epochMs: number): { y: number; m: number } {
  const d = new Date(epochMs + JST_OFFSET_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
}

export interface CanRefillInput {
  lastRefilledIso: string | null;
  nowMs: number;
}

export type CanRefillResult = { allowed: true } | { allowed: false; reason: string };

export function canRefillThisMonth(input: CanRefillInput): CanRefillResult {
  if (!input.lastRefilledIso) return { allowed: true };
  const last = jstYearMonth(new Date(input.lastRefilledIso).getTime());
  const now = jstYearMonth(input.nowMs);
  if (last.y === now.y && last.m === now.m) {
    return { allowed: false, reason: '今月はすでに補填済みです（月1回まで）' };
  }
  return { allowed: true };
}
```

Run: `npm test -- tests/unit/streak-refill.test.ts`
Expected: 全 PASS

- [ ] **Step 3: コミット**

```bash
git add src/lib/streak/refill.ts tests/unit/streak-refill.test.ts
git commit -m "feat(streak): add monthly-refill eligibility helper"
```

---

### Task 9: refillStreak Server Action

**Files:**
- Create: `app/actions/streak.ts`

- [ ] **Step 1: 実装**

```ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/src/lib/supabase/server';
import { createServiceClient } from '@/src/lib/supabase/service';
import { canRefillThisMonth } from '@/src/lib/streak/refill';
import { todayJst } from '@/src/lib/time/jst';

const RefillSchema = z.object({ note: z.string().max(200).optional() });

export async function refillStreak(formData: FormData): Promise<{ error?: string; ok?: true }> {
  const supabaseAuth = await createClient();
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) redirect('/admin/login');

  const parsed = RefillSchema.safeParse({ note: formData.get('note') ?? undefined });
  if (!parsed.success) return { error: 'メモは200文字以内にしてください' };

  const supabase = createServiceClient();

  const { data: lastLog } = await supabase
    .from('streak_refill_log')
    .select('refilled_at')
    .order('refilled_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const verdict = canRefillThisMonth({
    lastRefilledIso: lastLog?.refilled_at ?? null,
    nowMs: Date.now(),
  });
  if (!verdict.allowed) return { error: verdict.reason };

  const { error: logError } = await supabase
    .from('streak_refill_log')
    .insert({ note: parsed.data.note ?? null });
  if (logError) return { error: `補填ログの記録に失敗: ${logError.message}` };

  const { data: streak, error: readError } = await supabase
    .from('streaks')
    .select('id, current_days, longest_days')
    .limit(1)
    .single();
  if (readError || !streak) return { error: `ストリーク取得失敗: ${readError?.message ?? '不明'}` };

  const nextCurrent = streak.current_days + 1;
  const nextLongest = Math.max(streak.longest_days, nextCurrent);
  const today = todayJst(new Date());

  const { error: updateError } = await supabase
    .from('streaks')
    .update({
      current_days: nextCurrent,
      longest_days: nextLongest,
      last_completed_date: today,
    })
    .eq('id', streak.id);
  if (updateError) return { error: `ストリーク更新失敗: ${updateError.message}` };

  revalidatePath('/admin');
  revalidatePath('/admin/streak');
  return { ok: true };
}
```

- [ ] **Step 2: typecheck**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 3: コミット**

```bash
git add app/actions/streak.ts
git commit -m "feat(streak): add parent streak refill server action"
```

---

### Task 10: ストリーク補填 UI

**Files:**
- Create: `app/admin/(protected)/streak/page.tsx`
- Create: `app/admin/(protected)/streak/refill-button.tsx`
- Modify: `app/admin/(protected)/layout.tsx`

- [ ] **Step 1: Client Component**

`app/admin/(protected)/streak/refill-button.tsx`:

```tsx
'use client';

import { useState, useTransition } from 'react';
import { refillStreak } from '@/app/actions/streak';

interface Props {
  disabled: boolean;
  disabledReason?: string;
}

export function RefillButton({ disabled, disabledReason }: Props) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  return (
    <form
      action={(formData) =>
        start(async () => {
          const result = await refillStreak(formData);
          setMessage(result.error ?? '補填しました');
        })
      }
      className="space-y-3"
    >
      <label className="block space-y-1">
        <span className="text-sm text-slate-600">メモ（任意）</span>
        <input
          name="note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          className="w-full rounded border border-slate-300 px-3 py-2"
        />
      </label>
      <button
        type="submit"
        disabled={disabled || pending}
        className="rounded bg-indigo-600 px-4 py-2 text-white disabled:bg-slate-300"
      >
        {pending ? '処理中…' : '今月の補填を使う'}
      </button>
      {disabled && disabledReason ? (
        <p className="text-sm text-amber-700">{disabledReason}</p>
      ) : null}
      {message ? <p className="text-sm text-slate-700">{message}</p> : null}
    </form>
  );
}
```

- [ ] **Step 2: Server Component**

`app/admin/(protected)/streak/page.tsx`:

```tsx
import { createServiceClient } from '@/src/lib/supabase/service';
import { canRefillThisMonth } from '@/src/lib/streak/refill';
import { RefillButton } from './refill-button';

export default async function StreakRefillPage() {
  const supabase = createServiceClient();

  const [{ data: streak }, { data: lastLog }] = await Promise.all([
    supabase.from('streaks').select('current_days, longest_days, last_completed_date').limit(1).single(),
    supabase
      .from('streak_refill_log')
      .select('refilled_at')
      .order('refilled_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const verdict = canRefillThisMonth({
    lastRefilledIso: lastLog?.refilled_at ?? null,
    nowMs: Date.now(),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">ストリーク補填</h1>
      <p className="text-sm text-slate-600">
        病気や旅行など特別な事情で学習できなかった日を 1 日分補填します（月 1 回まで）。
      </p>
      <div className="rounded border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-600">現在のストリーク</p>
        <p className="text-2xl font-bold">🔥 {streak?.current_days ?? 0} 日</p>
        <p className="text-xs text-slate-500">最長 {streak?.longest_days ?? 0} 日</p>
      </div>
      <RefillButton
        disabled={!verdict.allowed}
        disabledReason={verdict.allowed ? undefined : verdict.reason}
      />
    </div>
  );
}
```

- [ ] **Step 3: ナビに追加**

`app/admin/(protected)/layout.tsx` の既存の nav `<Link>` 群に追加:

```tsx
<Link href="/admin/streak" className="text-sm text-slate-600 hover:text-slate-900">
  ストリーク補填
</Link>
```

- [ ] **Step 4: typecheck + 目視**

Run: `npm run typecheck`
Run: `npm run dev` → `/admin/streak`
Expected: ボタン押下で current_days が +1 され、同月の再度押下でエラーメッセージ

- [ ] **Step 5: コミット**

```bash
git add app/admin/(protected)/streak app/admin/(protected)/layout.tsx
git commit -m "feat(admin): add streak refill page with monthly limit"
```

---

### Task 11: ストリーク補填 E2E

**Files:**
- Create: `tests/e2e/streak-refill.spec.ts`

- [ ] **Step 1: E2E を書く**

```ts
import { test, expect } from '@playwright/test';
import { loginAsParent, resetDb } from './fixtures/setup';

test.describe('streak refill', () => {
  test.beforeEach(async () => {
    await resetDb();
  });

  test('refills once and blocks second attempt in same month', async ({ page }) => {
    await loginAsParent(page);
    await page.goto('/admin/streak');
    await page.getByRole('button', { name: /今月の補填を使う/ }).click();
    await expect(page.getByText(/補填しました/)).toBeVisible();

    // 再読み込みで disabled になることを確認
    await page.reload();
    const btn = page.getByRole('button', { name: /今月の補填を使う/ });
    await expect(btn).toBeDisabled();
    await expect(page.getByText(/月1回まで/)).toBeVisible();
  });
});
```

※ `resetDb` が `streak_refill_log` をクリアする必要がある。fixture を確認し、必要なら追加:

```ts
await supabase.from('streak_refill_log').delete().neq('id', '00000000-0000-0000-0000-000000000000');
```

- [ ] **Step 2: 実行**

Run: `npm run test:e2e -- tests/e2e/streak-refill.spec.ts`
Expected: PASS

- [ ] **Step 3: コミット**

```bash
git add tests/e2e/streak-refill.spec.ts tests/e2e/fixtures/setup.ts
git commit -m "test(e2e): cover parent streak refill monthly limit"
```

---

### Task 12: 全体統合確認

- [ ] **Step 1: 全ユニット緑**

Run: `npm test`
Expected: 全 PASS

- [ ] **Step 2: 型チェック**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 3: Lint**

Run: `npm run lint`
Expected: 0 エラー

- [ ] **Step 4: 全 E2E 緑**

Run: `npm run test:e2e`
Expected: 全 PASS

- [ ] **Step 5: ビルド**

Run: `npm run build`
Expected: 成功

---

## Self-Review

- [ ] 仕様網羅: 4.6 の3ビュー / 5.6 CSV エクスポート / 4.7 親の特別補填（月1回）すべてタスク化
- [ ] プレースホルダなし
- [ ] 型整合: `AnswerRow` は weakTopics / dailyBuckets で名前衝突を避けるため import 時に alias している

## Execution Handoff

計画完成。`docs/superpowers/plans/2026-04-18-phase5-dashboard-csv.md` に保存。
