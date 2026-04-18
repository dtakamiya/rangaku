# Phase 2b: 問題バルクインポート + PIN ロック 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 親が JSON でまとめ登録できる問題バルクインポートと、子 PIN 連続失敗5回で10分ロックする機能を、テスト付きで完成・コミットする。

**Architecture:** 既存 Next.js App Router + Supabase Server Actions の上に、`src/lib/questions/parseImport.ts`（純粋関数）と `src/lib/auth/pinLock.ts`（インメモリ状態）を追加。UI は `/admin/questions/import`（ペースト→プレビュー→一括登録）と `app/actions/auth.ts` のログインフローを拡張。

**Tech Stack:** Next.js 15, TypeScript strict, Supabase, Zod, Vitest, Playwright, bcryptjs。

**Spec:** `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`（セクション 4.7、8、5.2）

**Prerequisite:** Phase 1+2+3+4 完了済（本計画開始時点で、未コミットで実装が着手されている状態を前提とし、整合性を検証しながら確定させる）。

---

## 現状の未コミット実装

以下はすでに作業ツリーに存在する（`git status` 参照）。本計画では動作確認・テスト補強・コミット整理を行う。

```
src/lib/auth/pinLock.ts                         # 実装済
src/lib/questions/parseImport.ts                # 実装済
app/actions/auth.ts                             # PIN ロック連携を追加済
app/actions/questions.ts                        # bulkImportQuestions を追加済
app/admin/(protected)/questions/import/page.tsx # 実装済
app/admin/(protected)/questions/import/import-client.tsx
app/admin/(protected)/layout.tsx                # ナビに「一括登録」追加
tests/unit/pinLock.test.ts                      # 実装済
tests/unit/questions-parse-import.test.ts       # 実装済
tests/e2e/questions-import.spec.ts              # 実装済
```

本計画では上記の **品質保証**（テスト全通過、整合性確認、エラーハンドリング仕上げ）と、**2点の追加**を行う:

1. 親ダッシュボードの「在庫ゼロ科目」警告（spec 4.7 と 8）
2. Import テンプレートのダウンロード導線（UX 改善）

---

## File Structure

### 既存（確認のみ）

| ファイル | 責務 |
|---|---|
| `src/lib/auth/pinLock.ts` | 純粋: 失敗カウント状態遷移 + インメモリ Map |
| `src/lib/questions/parseImport.ts` | 純粋: JSON テキスト→`ImportItem[]` Zod 検証 |
| `app/actions/auth.ts` | `loginWithPin` にロック判定・失敗時インクリメント |
| `app/actions/questions.ts` | `bulkImportQuestions(formData)`: トピック解決→INSERT→srs_cards INSERT |
| `app/admin/(protected)/questions/import/page.tsx` | Server Component: Supabase Auth gate |
| `app/admin/(protected)/questions/import/import-client.tsx` | Client: textarea + submit + エラー一覧 |
| `app/admin/(protected)/layout.tsx` | ナビ「一括登録」Link |
| `tests/unit/pinLock.test.ts` | 5失敗→ロック、期限切れで解除 |
| `tests/unit/questions-parse-import.test.ts` | スキーマ/多件エラー検証 |
| `tests/e2e/questions-import.spec.ts` | 貼り付け→登録→出題可能 |

### 新規作成

```
app/admin/(protected)/questions/import/sample.json       # 静的 JSON サンプル
app/admin/(protected)/questions/import/template-link.tsx # 「テンプレートをダウンロード」リンク
src/lib/admin/inventoryWarning.ts                        # 純粋: 在庫ゼロ科目抽出
tests/unit/inventory-warning.test.ts
```

### 修正

```
app/admin/(protected)/questions/import/page.tsx   # sample.json 導線を埋め込む
app/admin/(protected)/page.tsx                    # 在庫ゼロ科目の警告表示
```

---

### Task 1: PIN ロック純粋関数の回帰テスト確認

**Files:**
- Test: `tests/unit/pinLock.test.ts`
- Verify: `src/lib/auth/pinLock.ts`

- [ ] **Step 1: 既存テストを全件実行し、緑であることを確認**

Run: `npm test -- tests/unit/pinLock.test.ts`
Expected: 全テスト PASS

- [ ] **Step 2: 欠けているエッジケースを追加テスト**

`tests/unit/pinLock.test.ts` の末尾に追加:

```ts
it('resetAttempt removes entry', () => {
  setAttempt('k', { count: 3, lockedUntil: null });
  resetAttempt('k');
  expect(getAttempt('k')).toBeUndefined();
});

it('unlocks and resets count after lock window expires', () => {
  const base = 1_700_000_000_000;
  const locked: AttemptState = { count: MAX_ATTEMPTS, lockedUntil: base + LOCK_DURATION_MS };
  const afterWindow = base + LOCK_DURATION_MS + 1;
  expect(isLocked({ current: locked, now: afterWindow })).toEqual({
    isLocked: false,
    remainingMs: 0,
  });
  // 実装は expired lock を受け取ると count を 1 からリスタートする（hadExpiredLock 分岐）。
  const next = recordFailure({ current: locked, now: afterWindow });
  expect(next.count).toBe(1);
  expect(next.lockedUntil).toBeNull();
});
```

※ 型名は `AttemptState`（`type` import を追加）。

- [ ] **Step 3: テスト実行**

Run: `npm test -- tests/unit/pinLock.test.ts`
Expected: 全 PASS

- [ ] **Step 4: コミット**

```bash
git add src/lib/auth/pinLock.ts tests/unit/pinLock.test.ts
git commit -m "feat(auth): add PIN lock with 5-fail/10-min window"
```

---

### Task 2: PIN ロックのログイン統合をコミット

**Files:**
- Modify: `app/actions/auth.ts`

- [ ] **Step 1: 既存実装をレビュー**

確認ポイント:
- `LOCK_KEY` が単一ユーザー前提の固定値 `'child:default'`
- 認証成功時 `resetAttempt(LOCK_KEY)` が呼ばれている
- ロック中はメッセージ「ロック中だよ。あと約X分待ってね」
- 失敗時「あとN回」が表示される

- [ ] **Step 2: 型エラーチェック**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 3: コミット**

```bash
git add app/actions/auth.ts
git commit -m "feat(auth): integrate PIN lock into loginWithPin"
```

---

### Task 3: parseImport 純粋関数のテスト強化

**Files:**
- Test: `tests/unit/questions-parse-import.test.ts`
- Verify: `src/lib/questions/parseImport.ts`

- [ ] **Step 1: 既存テストを実行**

Run: `npm test -- tests/unit/questions-parse-import.test.ts`
Expected: PASS

- [ ] **Step 2: 境界値テストを追加**

`tests/unit/questions-parse-import.test.ts` の末尾に:

```ts
it('rejects choices with fewer than 4 items', () => {
  const input = JSON.stringify([{
    subject: '算数', topic: '四則演算',
    stem: 'test', choices: ['a','b','c'], correct_index: 0, difficulty: 1,
  }]);
  const result = parseJsonImport(input);
  expect(result.ok).toBe(false);
});

it('rejects correct_index out of range', () => {
  const input = JSON.stringify([{
    subject: '算数', topic: '四則演算',
    stem: 'test', choices: ['a','b','c','d'], correct_index: 4, difficulty: 1,
  }]);
  const result = parseJsonImport(input);
  expect(result.ok).toBe(false);
});

it('aggregates errors across multiple rows', () => {
  const input = JSON.stringify([
    { subject: '算数', topic: 'x', stem: 's', choices: ['a','b','c','d'], correct_index: 0, difficulty: 1 },
    { subject: '', topic: '', stem: '', choices: [], correct_index: -1, difficulty: 0 },
  ]);
  const result = parseJsonImport(input);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.errors.some((e) => e.index === 1)).toBe(true);
});

it('topicKey is stable and differentiates similar strings', () => {
  expect(topicKey('算数','a')).toBe(topicKey('算数','a'));
  expect(topicKey('算数','a')).not.toBe(topicKey('算数','ab'));
  expect(topicKey(' 算数 ',' a ')).toBe(topicKey('算数','a'));
});
```

- [ ] **Step 3: テスト実行**

Run: `npm test -- tests/unit/questions-parse-import.test.ts`
Expected: 全 PASS

- [ ] **Step 4: コミット**

```bash
git add src/lib/questions/parseImport.ts tests/unit/questions-parse-import.test.ts
git commit -m "feat(questions): add JSON bulk import parser with Zod validation"
```

---

### Task 4: bulkImportQuestions Server Action のコミット

**Files:**
- Modify: `app/actions/questions.ts`

- [ ] **Step 1: 実装を確認**

確認ポイント:
- 認証（Supabase Auth user）を `/admin/login` で gate
- Zod 検証済みアイテムを `topics` テーブルとジョイン解決
- エラーがあれば `BulkImportResult.errors` で返却（部分登録しない）
- `questions` INSERT → `srs_cards` INSERT を両方成功させる
- `revalidatePath('/admin')` を呼ぶ

- [ ] **Step 2: srs_cards INSERT 失敗時のロールバック方針を明文化**

`app/actions/questions.ts` の `bulkImportQuestions` の冒頭（関数ブロック先頭）にコメントを1行追加:

```ts
// srs_cards 作成に失敗した場合は questions は残るが、active=true なので運用上は再実行で
// UNIQUE(question_id) 制約により衝突して検知できる。手動で srs_cards を補完する運用とする。
```

※ 1 行のみ。理由がコメントに必須。

- [ ] **Step 3: typecheck**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 4: コミット**

```bash
git add app/actions/questions.ts
git commit -m "feat(questions): add bulk import server action"
```

---

### Task 5: 一括登録 UI のコミット + テンプレートリンク追加

**Files:**
- Create: `app/admin/(protected)/questions/import/sample.json`
- Create: `app/admin/(protected)/questions/import/template-link.tsx`
- Modify: `app/admin/(protected)/questions/import/page.tsx`
- Modify: `app/admin/(protected)/questions/import/import-client.tsx`（必要なら）

- [ ] **Step 1: テンプレート JSON を作成**

`app/admin/(protected)/questions/import/sample.json`:

```json
[
  {
    "subject": "算数",
    "topic": "四則演算",
    "stem": "3 + 4 = ?",
    "choices": ["5", "6", "7", "8"],
    "correct_index": 2,
    "difficulty": 1,
    "explanation": "3に4を足すと7。"
  }
]
```

- [ ] **Step 2: ダウンロードリンク用 Client Component を作成**

`app/admin/(protected)/questions/import/template-link.tsx`:

```tsx
'use client';

import { useEffect, useState } from 'react';
import sample from './sample.json';

export function TemplateLink() {
  const [href, setHref] = useState<string>('');

  useEffect(() => {
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    setHref(url);
    return () => URL.revokeObjectURL(url);
  }, []);

  if (!href) return null;
  return (
    <a
      href={href}
      download="questions-template.json"
      className="text-sm text-indigo-600 hover:underline"
    >
      テンプレートをダウンロード
    </a>
  );
}
```

- [ ] **Step 3: import ページに導線を差し込む**

`app/admin/(protected)/questions/import/page.tsx` に `<TemplateLink />` を既存のヘッダー付近に追加する。既存のレイアウトを尊重し、タイトルの隣に配置:

```tsx
import { TemplateLink } from './template-link';
// …
<header className="flex items-center justify-between">
  <h1 className="text-2xl font-bold">問題の一括登録</h1>
  <TemplateLink />
</header>
```

- [ ] **Step 4: dev サーバで目視確認**

Run: `npm run dev`（別ターミナル）
Open: `http://localhost:3000/admin/questions/import`
Check: 「テンプレートをダウンロード」リンクが表示され、クリックで `questions-template.json` がダウンロードされる

- [ ] **Step 5: E2E 既存テストを実行**

Run: `npm run test:e2e -- tests/e2e/questions-import.spec.ts`
Expected: PASS

- [ ] **Step 6: コミット**

```bash
git add app/admin/(protected)/questions/import app/admin/(protected)/layout.tsx tests/e2e/questions-import.spec.ts
git commit -m "feat(admin): add bulk question import page with JSON template"
```

---

### Task 6: 在庫ゼロ科目抽出の純粋関数（RED）

**Files:**
- Create: `src/lib/admin/inventoryWarning.ts`
- Test: `tests/unit/inventory-warning.test.ts`

- [ ] **Step 1: 失敗するテストを書く**

`tests/unit/inventory-warning.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { findEmptySubjects } from '@/src/lib/admin/inventoryWarning';

type Subject = { id: string; name: string; order_idx: number };
type QuestionRow = { topics: { subjects: { id: string } | null } | null };

describe('findEmptySubjects', () => {
  const subjects: Subject[] = [
    { id: 's1', name: '国語', order_idx: 1 },
    { id: 's2', name: '算数', order_idx: 2 },
    { id: 's3', name: '英語', order_idx: 3 },
  ];

  it('returns all subjects when no questions exist', () => {
    const result = findEmptySubjects(subjects, []);
    expect(result.map((s) => s.id)).toEqual(['s1','s2','s3']);
  });

  it('returns subjects with zero active questions', () => {
    const rows: QuestionRow[] = [
      { topics: { subjects: { id: 's1' } } },
      { topics: { subjects: { id: 's2' } } },
    ];
    const result = findEmptySubjects(subjects, rows);
    expect(result.map((s) => s.id)).toEqual(['s3']);
  });

  it('preserves order_idx sort', () => {
    const shuffled: Subject[] = [
      { id: 's3', name: '英語', order_idx: 3 },
      { id: 's1', name: '国語', order_idx: 1 },
      { id: 's2', name: '算数', order_idx: 2 },
    ];
    const result = findEmptySubjects(shuffled, []);
    expect(result.map((s) => s.order_idx)).toEqual([1, 2, 3]);
  });
});
```

- [ ] **Step 2: テスト実行で失敗確認**

Run: `npm test -- tests/unit/inventory-warning.test.ts`
Expected: FAIL（`findEmptySubjects` is not a function）

---

### Task 7: 在庫ゼロ科目抽出の実装（GREEN）

- [ ] **Step 1: 最小実装を書く**

`src/lib/admin/inventoryWarning.ts`:

```ts
export interface Subject {
  id: string;
  name: string;
  order_idx: number;
}

export interface QuestionRow {
  topics: { subjects: { id: string } | null } | null;
}

export function findEmptySubjects(subjects: Subject[], rows: QuestionRow[]): Subject[] {
  const nonEmpty = new Set<string>();
  for (const row of rows) {
    const id = row.topics?.subjects?.id;
    if (id) nonEmpty.add(id);
  }
  return subjects
    .filter((s) => !nonEmpty.has(s.id))
    .slice()
    .sort((a, b) => a.order_idx - b.order_idx);
}
```

- [ ] **Step 2: テスト実行で緑確認**

Run: `npm test -- tests/unit/inventory-warning.test.ts`
Expected: 全 PASS

- [ ] **Step 3: コミット**

```bash
git add src/lib/admin/inventoryWarning.ts tests/unit/inventory-warning.test.ts
git commit -m "feat(admin): add pure helper to detect empty-inventory subjects"
```

---

### Task 8: ダッシュボードに在庫ゼロ警告を表示

**Files:**
- Modify: `app/admin/(protected)/page.tsx`

- [ ] **Step 1: `subjects` 全件取得を追加**

既存の `Promise.all` の並列クエリ末尾に追加:

```ts
supabase
  .from('subjects')
  .select('id, name, order_idx')
  .order('order_idx', { ascending: true }),
```

対応する分割代入に `{ data: allSubjects }` を追加。

- [ ] **Step 2: `findEmptySubjects` を呼び、UI を挿入**

import を追加:

```ts
import { findEmptySubjects } from '@/src/lib/admin/inventoryWarning';
```

`inventory` セクションの直前（コンテンツ在庫 `<section>` の直前）に挿入:

```tsx
{(() => {
  const empty = findEmptySubjects(
    (allSubjects ?? []) as { id: string; name: string; order_idx: number }[],
    (inventory ?? []) as unknown as { topics: { subjects: { id: string } | null } | null }[],
  );
  if (empty.length === 0) return null;
  return (
    <aside
      className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
      role="status"
    >
      在庫が0件の科目があります: {empty.map((s) => s.name).join('、')}
    </aside>
  );
})()}
```

- [ ] **Step 3: typecheck**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 4: dev サーバで目視確認（在庫ゼロの状態を作って）**

Run: `npm run dev`
Manually: 1 科目のすべての問題を `active=false` にするか、未登録のままログイン → 警告バナー表示

- [ ] **Step 5: コミット**

```bash
git add app/admin/(protected)/page.tsx
git commit -m "feat(admin): warn on subjects with zero active questions"
```

---

### Task 9: 全体の統合テスト

- [ ] **Step 1: ユニットテスト全通過**

Run: `npm test`
Expected: 全 PASS（既存 + 追加分）

- [ ] **Step 2: 型チェック**

Run: `npm run typecheck`
Expected: 0 エラー

- [ ] **Step 3: Lint**

Run: `npm run lint`
Expected: 0 エラー

- [ ] **Step 4: E2E 全通過**

Run: `npm run test:e2e`
Expected: 全 PASS

- [ ] **Step 5: 動作確認（golden path）**

Run: `npm run dev`
Flow:
1. `/admin/login` で Supabase Auth ログイン
2. `/admin/questions/import` を開きテンプレートをダウンロード
3. テンプレートをコピペで貼り付けて「登録」
4. `/admin` ダッシュボードで「登録問題数」が増えている
5. `/login` で 5 回間違えたら 10 分ロックの文言が出る

- [ ] **Step 6: 最終コミット（必要なら）**

動作確認で見つかった修正のみ、個別にコミット。

---

## Self-Review

- [ ] 仕様網羅: 4.7 PIN 5 回失敗→10 分ロック / 8 バルクインポート / 4.7 在庫ゼロ警告 — すべてタスクに存在
- [ ] プレースホルダなし: TODO や「あとで」といった記述なし
- [ ] 型整合: `BulkImportResult`, `ImportItem`, `PinAttemptState` 型名が一致

## Execution Handoff

計画完成。`docs/superpowers/plans/2026-04-18-phase2b-bulk-import-pin-lock.md` に保存。実行方式は、すべての Phase 系列と同様に選択可能（Subagent-Driven / Inline Execution）。
