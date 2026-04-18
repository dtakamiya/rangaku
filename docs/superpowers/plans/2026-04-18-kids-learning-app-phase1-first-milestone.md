# 子供向け継続学習アプリ - Phase 1: 基盤 + 初回学習ループ 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 「子供がPINでログインし、1問回答すると1pt獲得できる」最初のマイルストーンまでを動かす。

**Architecture:** Next.js App Router (Server Components + Server Actions) + Supabase (Postgres + RLS + Auth) + Vercel。ポイント台帳はイミュータブル追記、書込はService Role Key経由のServer Actionsのみ。子はPIN cookie認証、親はSupabase Auth。

**Tech Stack:** Next.js 15, TypeScript strict, Tailwind CSS, shadcn/ui, Supabase (supabase-ssr, supabase-js), Zod, Vitest, Playwright, bcryptjs, ts-fsrs（Phase 3で本格活用、今回は型定義のみ）

**Scope（このプラン）:** Foundation (Phase 1) + 最小の学習ループ (Phase 2前半) → 1問回答で1pt獲得できる動く製品。

**対象外（次プラン）:** デイリーミッション、SRSキュー構築、ストリーク、報酬カタログ、親ダッシュボードの可視化。

**設計書参照:** `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`

---

## File Structure（このプランで作成/修正するファイル）

### 新規作成

```
package.json
tsconfig.json
next.config.ts
tailwind.config.ts
postcss.config.mjs
.env.local.example
.gitignore
README.md

app/
├─ layout.tsx                      # ルートレイアウト
├─ page.tsx                        # / : 子ホーム（要PIN）
├─ globals.css                     # Tailwindベース
├─ (child)/
│  ├─ layout.tsx                   # 子レイアウト（PIN gate）
│  ├─ play/page.tsx                # 問題画面
│  └─ result/page.tsx              # 結果フィードバック
├─ admin/
│  ├─ layout.tsx                   # 親レイアウト（Supabase Auth gate）
│  ├─ page.tsx                     # 親ダッシュボード（MVP: 最小）
│  ├─ login/page.tsx               # 親ログイン
│  └─ questions/new/page.tsx       # 問題1件登録フォーム
├─ login/
│  └─ page.tsx                     # 子PIN入力
└─ actions/
   ├─ auth.ts                      # PIN認証・親認証のServer Actions
   ├─ questions.ts                 # 問題作成 Server Action
   └─ answer.ts                    # 回答送信 Server Action

src/
├─ lib/
│  ├─ supabase/
│  │  ├─ server.ts                 # サーバ用client
│  │  ├─ browser.ts                # ブラウザ用client
│  │  └─ service.ts                # Service Role client（Server Actions限定）
│  ├─ auth/
│  │  ├─ pin.ts                    # PIN hash/verify
│  │  └─ session.ts                # 子セッションCookie管理
│  ├─ points/
│  │  └─ calculate.ts              # ポイント計算（純粋関数）
│  └─ srs/
│     └─ rating.ts                 # FSRS評価マッピング（純粋関数）
├─ types/
│  ├─ db.ts                        # Supabase自動生成型
│  └─ domain.ts                    # ドメイン型
└─ components/
   ├─ ui/                          # shadcn/ui（必要分のみ）
   └─ child/
      ├─ question-card.tsx         # 問題表示
      └─ answer-feedback.tsx       # 正誤表示

supabase/
├─ config.toml                     # supabase CLI設定
├─ migrations/
│  └─ 20260418000001_initial_schema.sql
└─ seed.sql

tests/
├─ unit/
│  ├─ points-calculate.test.ts
│  └─ srs-rating.test.ts
└─ e2e/
   └─ first-milestone.spec.ts

vitest.config.ts
playwright.config.ts
```

### ディレクトリ責務

- **`app/`**: Next.js ルーティング。(child)は子供ゾーン、adminは親ゾーン
- **`app/actions/`**: Server Actions（DB書込の唯一の入口）
- **`src/lib/`**: 外部依存から独立した純粋ロジック（テスト容易）
- **`src/components/`**: UIプリミティブ
- **`supabase/migrations/`**: DBスキーマ（1本のマイグレーションでMVP全テーブル作成）
- **`tests/`**: 純粋関数はunit、重要フローはE2E

---

## Task 1: プロジェクト初期化（Next.js + TypeScript）

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `.gitignore`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`

- [ ] **Step 1: リポジトリルートでNext.jsプロジェクトを初期化**

Run:
```bash
cd /Users/takamiyadaisuke/work/rangaku
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir=false --import-alias="@/*" --no-turbopack --use-npm
```

プロンプトは全てデフォルト推奨値を選択。ディレクトリが空でない警告が出たら `y` で続行。

- [ ] **Step 2: .gitignoreに追記**

`.gitignore` に以下を追加（既存内容の末尾に）:

```
# Environment
.env.local
.env*.local

# Supabase
supabase/.branches
supabase/.temp

# Claude / tooling
.omc/
```

- [ ] **Step 3: git init + 初回コミット**

```bash
cd /Users/takamiyadaisuke/work/rangaku
git init
git add .
git commit -m "chore: initialize Next.js project"
```

- [ ] **Step 4: 動作確認**

Run: `npm run dev`
Expected: `http://localhost:3000` でNext.jsデフォルトページが表示される。確認後 Ctrl+C で停止。

- [ ] **Step 5: TypeScript strict化**

`tsconfig.json` の `compilerOptions` に以下を確認/追加:

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  }
}
```

- [ ] **Step 6: コミット**

```bash
git add tsconfig.json .gitignore
git commit -m "chore: enable TypeScript strict mode"
```

---

## Task 2: shadcn/ui + 必要パッケージのセットアップ

**Files:**
- Create: `components.json`, `src/components/ui/button.tsx`, `src/components/ui/input.tsx`, `src/components/ui/card.tsx`
- Modify: `package.json`

- [ ] **Step 1: shadcn/uiを初期化**

```bash
npx shadcn@latest init -d
```

プロンプト:
- Style: Default
- Base color: Slate
- CSS variables: Yes

`components.json` が生成される。

- [ ] **Step 2: 最小限のコンポーネントをインストール**

```bash
npx shadcn@latest add button input card label
```

- [ ] **Step 3: 追加の実行時依存をインストール**

```bash
npm install zod bcryptjs @supabase/supabase-js @supabase/ssr ts-fsrs
npm install -D @types/bcryptjs
```

- [ ] **Step 4: テスト依存をインストール**

```bash
npm install -D vitest @vitest/ui @vitejs/plugin-react happy-dom @playwright/test
npx playwright install chromium
```

- [ ] **Step 5: package.jsonスクリプトを整備**

`package.json` の `scripts` を以下に更新（既存を上書き）:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test"
  }
}
```

- [ ] **Step 6: コミット**

```bash
git add .
git commit -m "chore: add shadcn/ui, supabase, testing deps"
```

---

## Task 3: Vitest設定

**Files:**
- Create: `vitest.config.ts`

- [ ] **Step 1: vitest.config.tsを作成**

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
});
```

- [ ] **Step 2: 動作確認用のダミーテストを作成**

`tests/unit/smoke.test.ts`:

```ts
import { describe, it, expect } from 'vitest';

describe('smoke', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 3: テスト実行**

Run: `npm test`
Expected: 1 test passed.

- [ ] **Step 4: ダミーテストを削除してコミット**

```bash
rm tests/unit/smoke.test.ts
git add vitest.config.ts package.json
git commit -m "chore: configure Vitest"
```

---

## Task 4: Supabase クラウド接続セットアップ

**Prerequisite（ユーザー側で完了済み前提）:**
- Supabase CLI インストール済み (`brew install supabase/tap/supabase`)
- Supabase クラウドプロジェクト作成済み
- `supabase login` 完了
- `supabase init` + `supabase link --project-ref <ref>` 完了
- Project URL, anon key, service_role key, project ref を取得済み

**Files:**
- Create: `.env.local.example`, `.env.local`

- [ ] **Step 1: ユーザーからクラウドプロジェクトの接続情報を受け取る**

以下4つの値をユーザーに聞いて記録:
- `NEXT_PUBLIC_SUPABASE_URL` (例: `https://xxxx.supabase.co`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_PROJECT_REF` (例: `xxxx`、URLのサブドメイン部分)

- [ ] **Step 2: .env.localを作成**

`.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=<受け取ったURL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<受け取ったanon key>
SUPABASE_SERVICE_ROLE_KEY=<受け取ったservice_role key>
SUPABASE_PROJECT_REF=<受け取ったref>
```

- [ ] **Step 3: .env.local.example**

`.env.local.example`:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_PROJECT_REF=
```

- [ ] **Step 4: Supabaseリンク確認**

```bash
cd /Users/takamiyadaisuke/work/rangaku
supabase status 2>&1 || echo "link: ok if config only"
cat supabase/config.toml | head -3
```

`supabase/config.toml` が存在すればOK。プロジェクトがリンクされているかは `supabase projects list` で確認。

- [ ] **Step 5: コミット**

```bash
git add supabase/config.toml .env.local.example
git commit -m "chore: setup Supabase cloud link"
```

---

## Task 5: DBスキーママイグレーション

**Files:**
- Create: `supabase/migrations/20260418000001_initial_schema.sql`

- [ ] **Step 1: マイグレーションファイルを作成**

`supabase/migrations/20260418000001_initial_schema.sql`:

```sql
-- ======================================
-- 拡張
-- ======================================
create extension if not exists "uuid-ossp";

-- ======================================
-- profiles: 子供プロファイル（MVP: 1行）
-- ======================================
create table profiles (
  id uuid primary key default uuid_generate_v4(),
  display_name text not null,
  pin_hash text not null,
  created_at timestamptz not null default now()
);

-- ======================================
-- subjects: 5科目固定
-- ======================================
create table subjects (
  id uuid primary key default uuid_generate_v4(),
  name text not null unique,
  order_idx int not null
);

create table topics (
  id uuid primary key default uuid_generate_v4(),
  subject_id uuid not null references subjects(id) on delete restrict,
  name text not null,
  order_idx int not null,
  unique (subject_id, name)
);

-- ======================================
-- questions: 4択MCQ
-- ======================================
create table questions (
  id uuid primary key default uuid_generate_v4(),
  topic_id uuid not null references topics(id) on delete restrict,
  stem text not null,
  choices jsonb not null,                       -- string[] (length=4)
  correct_index int not null check (correct_index between 0 and 3),
  difficulty int not null check (difficulty between 1 and 5),
  explanation text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index questions_topic_idx on questions(topic_id) where active = true;

-- ======================================
-- srs_cards: FSRSカード状態
-- ======================================
create table srs_cards (
  id uuid primary key default uuid_generate_v4(),
  question_id uuid not null unique references questions(id) on delete cascade,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  due_at timestamptz,
  last_review_at timestamptz,
  reps int not null default 0,
  lapses int not null default 0,
  state smallint not null default 0             -- 0=new, 1=learning, 2=review, 3=relearning
);

create index srs_cards_due_idx on srs_cards(due_at);

-- ======================================
-- answer_records: 回答履歴
-- ======================================
create table answer_records (
  id uuid primary key default uuid_generate_v4(),
  question_id uuid not null references questions(id) on delete restrict,
  selected_index int not null check (selected_index between 0 and 3),
  is_correct boolean not null,
  response_ms int not null,
  srs_rating smallint,                          -- 1..4
  answered_at timestamptz not null default now(),
  daily_mission_id uuid
);

create index answer_records_answered_idx on answer_records(answered_at desc);

-- ======================================
-- daily_missions: 1日1行
-- ======================================
create table daily_missions (
  id uuid primary key default uuid_generate_v4(),
  date date not null unique,
  target_count int not null default 20,
  completed_count int not null default 0,
  completed_at timestamptz
);

-- ======================================
-- streaks: 連続学習日数（MVP: 1行）
-- ======================================
create table streaks (
  id uuid primary key default uuid_generate_v4(),
  current_days int not null default 0,
  longest_days int not null default 0,
  last_completed_date date,
  freeze_tokens int not null default 0
);

-- ======================================
-- points_ledger: ポイント台帳（イミュータブル追記）
-- ======================================
create table points_ledger (
  id uuid primary key default uuid_generate_v4(),
  delta int not null,
  reason text not null,                         -- 'correct_answer' | 'streak_bonus' | ...
  ref_id uuid,
  created_at timestamptz not null default now()
);

create index points_ledger_created_idx on points_ledger(created_at desc);

create view points_balance as
  select coalesce(sum(delta), 0)::int as balance from points_ledger;

-- ======================================
-- reward_catalog
-- ======================================
create table reward_catalog (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  description text,
  point_cost int not null check (point_cost > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table redemption_requests (
  id uuid primary key default uuid_generate_v4(),
  reward_id uuid not null references reward_catalog(id) on delete restrict,
  point_cost_snapshot int not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  parent_note text
);

-- ======================================
-- RLS設定
-- ======================================
-- MVPでは子セッションはService Role経由にし、RLSはすべて有効化するが
-- Server Actionsからはservice roleでアクセスするためRLSを素通り。
-- 親画面もservice role経由でServer Actions化し、クライアント直接SELECTは将来検討。
alter table profiles enable row level security;
alter table subjects enable row level security;
alter table topics enable row level security;
alter table questions enable row level security;
alter table srs_cards enable row level security;
alter table answer_records enable row level security;
alter table daily_missions enable row level security;
alter table streaks enable row level security;
alter table points_ledger enable row level security;
alter table reward_catalog enable row level security;
alter table redemption_requests enable row level security;

-- すべてのテーブルで anon/authenticated は直接読み書き禁止（deny by default）
-- Server Actionsは service_role を使うためRLSをバイパス
```

- [ ] **Step 2: マイグレーションをクラウドDBに適用**

```bash
supabase db push
```

Expected: migrationsディレクトリのSQLがクラウドプロジェクトに適用される。プロンプトで確認を求められた場合は `y`。

- [ ] **Step 3: Supabase Dashboard でテーブル確認**

ブラウザで `https://supabase.com/dashboard/project/<PROJECT_REF>/editor` を開き、全テーブルが作成されていることを確認。

- [ ] **Step 4: コミット**

```bash
git add supabase/migrations/
git commit -m "feat(db): initial schema with RLS enabled"
```

---

## Task 6: シードデータ（5科目とトピック雛形）

**Files:**
- Create: `supabase/seed.sql`

- [ ] **Step 1: seed.sqlを作成**

```sql
-- supabase/seed.sql

-- 5科目
insert into subjects (name, order_idx) values
  ('国語', 1),
  ('算数/数学', 2),
  ('英語', 3),
  ('理科', 4),
  ('社会', 5);

-- 各科目に最低1トピック（あとで親が追加）
insert into topics (subject_id, name, order_idx)
select id, '一般', 1 from subjects;

-- ストリーク初期化（1行のみ）
insert into streaks default values;
```

- [ ] **Step 2: シードをクラウドDBに適用**

`supabase db push` はmigrationsのみ適用しseedは流さないため、seedは直接実行する:

```bash
supabase db execute --file supabase/seed.sql --linked
```

もしこのコマンドが無い場合（古いCLI）は、Supabase Dashboard の SQL Editor に `supabase/seed.sql` の中身を貼り付けて実行:
`https://supabase.com/dashboard/project/<PROJECT_REF>/sql`

- [ ] **Step 3: Dashboard の Table Editor で確認**

`https://supabase.com/dashboard/project/<PROJECT_REF>/editor` で:
- `subjects` テーブル: 5行
- `topics` テーブル: 5行
- `streaks` テーブル: 1行

- [ ] **Step 4: コミット**

```bash
git add supabase/seed.sql
git commit -m "feat(db): seed subjects and topics"
```

---

## Task 7: Supabaseクライアント Helper

**Files:**
- Create: `src/lib/supabase/server.ts`, `src/lib/supabase/browser.ts`, `src/lib/supabase/service.ts`
- Create: `src/types/db.ts`

- [ ] **Step 1: 型を生成（クラウドプロジェクトから）**

```bash
supabase gen types typescript --linked --schema public > src/types/db.ts
```

`src/types/db.ts` にPostgreSQL→TypeScriptの型定義が出力される。`--linked` は `supabase link` で紐付けたプロジェクトから取得する意味。

- [ ] **Step 2: Browser用クライアント**

`src/lib/supabase/browser.ts`:

```ts
import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/src/types/db';

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
```

- [ ] **Step 3: Server用クライアント（Supabase Auth用、親ログインで使用）**

`src/lib/supabase/server.ts`:

```ts
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@/src/types/db';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(arr) {
          try {
            arr.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options));
          } catch {}
        },
      },
    },
  );
}
```

- [ ] **Step 4: Service Roleクライアント（Server Actions限定）**

`src/lib/supabase/service.ts`:

```ts
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/src/types/db';

// WARNING: Server Actionsでのみ使用。クライアントに渡さないこと。
export function createServiceClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
```

- [ ] **Step 5: 型チェック**

Run: `npm run typecheck`
Expected: エラーなし。

- [ ] **Step 6: コミット**

```bash
git add src/
git commit -m "feat: add supabase client helpers and generated types"
```

---

## Task 8: ポイント計算（純粋関数 + テスト）

**Files:**
- Create: `tests/unit/points-calculate.test.ts`
- Create: `src/lib/points/calculate.ts`

- [ ] **Step 1: 失敗するテストを書く**

`tests/unit/points-calculate.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { calculatePoints } from '@/src/lib/points/calculate';

describe('calculatePoints', () => {
  it('難易度1・ストリーク0日: 1pt', () => {
    expect(calculatePoints({ difficulty: 1, streakDays: 0 })).toBe(1);
  });

  it('難易度3・ストリーク0日: 3pt', () => {
    expect(calculatePoints({ difficulty: 3, streakDays: 0 })).toBe(3);
  });

  it('難易度5・ストリーク0日: 5pt', () => {
    expect(calculatePoints({ difficulty: 5, streakDays: 0 })).toBe(5);
  });

  it('難易度1・ストリーク30日: 2pt (boost x2.0)', () => {
    expect(calculatePoints({ difficulty: 1, streakDays: 30 })).toBe(2);
  });

  it('難易度1・ストリーク60日: 2pt (上限2.0)', () => {
    expect(calculatePoints({ difficulty: 1, streakDays: 60 })).toBe(2);
  });

  it('難易度3・ストリーク15日: round(3 × 1.5) = 5pt', () => {
    expect(calculatePoints({ difficulty: 3, streakDays: 15 })).toBe(5);
  });

  it('範囲外の難易度は例外', () => {
    expect(() => calculatePoints({ difficulty: 0, streakDays: 0 })).toThrow();
    expect(() => calculatePoints({ difficulty: 6, streakDays: 0 })).toThrow();
  });

  it('負のストリークは0として扱う', () => {
    expect(calculatePoints({ difficulty: 2, streakDays: -5 })).toBe(2);
  });
});
```

- [ ] **Step 2: テストが失敗することを確認**

Run: `npm test -- points-calculate`
Expected: FAIL（ファイルが存在しない）。

- [ ] **Step 3: 最小実装**

`src/lib/points/calculate.ts`:

```ts
export interface CalculatePointsInput {
  difficulty: number;   // 1..5
  streakDays: number;
}

export function calculatePoints({ difficulty, streakDays }: CalculatePointsInput): number {
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
    throw new Error(`difficulty must be integer 1-5, got ${difficulty}`);
  }
  const safeStreak = Math.max(0, streakDays);
  const streakBonus = Math.min(1 + safeStreak / 30, 2.0);
  return Math.round(1 * difficulty * streakBonus);
}
```

- [ ] **Step 4: テスト合格を確認**

Run: `npm test -- points-calculate`
Expected: 8 passed.

- [ ] **Step 5: コミット**

```bash
git add src/lib/points/ tests/unit/points-calculate.test.ts
git commit -m "feat(points): add pure points calculator with tests"
```

---

## Task 9: SRS評価マッピング（純粋関数 + テスト）

**Files:**
- Create: `tests/unit/srs-rating.test.ts`
- Create: `src/lib/srs/rating.ts`

- [ ] **Step 1: 失敗するテスト**

`tests/unit/srs-rating.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { mapAnswerToFsrsRating } from '@/src/lib/srs/rating';

describe('mapAnswerToFsrsRating', () => {
  it('誤答はAgain(1)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: false, responseMs: 3000 })).toBe(1);
  });

  it('正答 15秒超はHard(2)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 20000 })).toBe(2);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 15001 })).toBe(2);
  });

  it('正答 5〜15秒はGood(3)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 5000 })).toBe(3);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 10000 })).toBe(3);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 15000 })).toBe(3);
  });

  it('正答 5秒未満はEasy(4)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 4999 })).toBe(4);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 100 })).toBe(4);
  });
});
```

- [ ] **Step 2: テスト失敗を確認**

Run: `npm test -- srs-rating`
Expected: FAIL.

- [ ] **Step 3: 最小実装**

`src/lib/srs/rating.ts`:

```ts
export type FsrsRating = 1 | 2 | 3 | 4; // Again | Hard | Good | Easy

export interface MapAnswerInput {
  isCorrect: boolean;
  responseMs: number;
}

export function mapAnswerToFsrsRating({ isCorrect, responseMs }: MapAnswerInput): FsrsRating {
  if (!isCorrect) return 1;
  if (responseMs > 15000) return 2;
  if (responseMs >= 5000) return 3;
  return 4;
}
```

- [ ] **Step 4: テスト合格を確認**

Run: `npm test -- srs-rating`
Expected: 4 passed.

- [ ] **Step 5: コミット**

```bash
git add src/lib/srs/ tests/unit/srs-rating.test.ts
git commit -m "feat(srs): add answer→FSRS rating mapper with tests"
```

---

## Task 10: PIN認証ロジック（純粋関数 + Cookieセッション）

**Files:**
- Create: `src/lib/auth/pin.ts`, `src/lib/auth/session.ts`
- Create: `tests/unit/auth-pin.test.ts`

- [ ] **Step 1: PINハッシュ関数のテスト**

`tests/unit/auth-pin.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { hashPin, verifyPin } from '@/src/lib/auth/pin';

describe('PIN hashing', () => {
  it('hashしたPINは元と異なる', async () => {
    const hash = await hashPin('1234');
    expect(hash).not.toBe('1234');
    expect(hash.length).toBeGreaterThan(20);
  });

  it('正しいPINで検証が通る', async () => {
    const hash = await hashPin('1234');
    expect(await verifyPin('1234', hash)).toBe(true);
  });

  it('異なるPINは失敗', async () => {
    const hash = await hashPin('1234');
    expect(await verifyPin('9999', hash)).toBe(false);
  });
});
```

- [ ] **Step 2: テスト失敗を確認**

Run: `npm test -- auth-pin`
Expected: FAIL.

- [ ] **Step 3: PIN関数の実装**

`src/lib/auth/pin.ts`:

```ts
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, SALT_ROUNDS);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash);
}
```

- [ ] **Step 4: テスト合格**

Run: `npm test -- auth-pin`
Expected: 3 passed.

- [ ] **Step 5: セッションCookieヘルパー**

`src/lib/auth/session.ts`:

```ts
import { cookies } from 'next/headers';

const COOKIE_NAME = 'child_session';
const MAX_AGE_DAYS = 30;

export async function createChildSession(profileId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, profileId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: MAX_AGE_DAYS * 24 * 60 * 60,
    path: '/',
  });
}

export async function getChildSession(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_NAME)?.value ?? null;
}

export async function clearChildSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
```

- [ ] **Step 6: コミット**

```bash
git add src/lib/auth/ tests/unit/auth-pin.test.ts
git commit -m "feat(auth): add PIN hashing and child session cookie"
```

---

## Task 11: 子プロファイル作成スクリプト + PIN認証Server Action

**Files:**
- Create: `scripts/create-child.ts`
- Create: `app/actions/auth.ts`

- [ ] **Step 1: 子プロファイル作成スクリプト**

`scripts/create-child.ts`:

```ts
// Usage: npx tsx scripts/create-child.ts "たろう" 1234
import { createServiceClient } from '@/src/lib/supabase/service';
import { hashPin } from '@/src/lib/auth/pin';

async function main() {
  const [name, pin] = process.argv.slice(2);
  if (!name || !pin) {
    console.error('Usage: tsx scripts/create-child.ts <name> <pin>');
    process.exit(1);
  }
  if (!/^\d{4,6}$/.test(pin)) {
    console.error('PIN must be 4-6 digits');
    process.exit(1);
  }

  const supabase = createServiceClient();
  const pin_hash = await hashPin(pin);
  const { data, error } = await supabase
    .from('profiles')
    .insert({ display_name: name, pin_hash })
    .select()
    .single();

  if (error) throw error;
  console.log(`Created profile: ${data.id} (${data.display_name})`);
}

main().catch(err => { console.error(err); process.exit(1); });
```

- [ ] **Step 2: tsxをインストールしてスクリプトを実行**

```bash
npm install -D tsx dotenv
npx tsx --env-file=.env.local scripts/create-child.ts "テスト太郎" 1234
```

Expected: `Created profile: <uuid> (テスト太郎)`

- [ ] **Step 3: PIN認証Server Action**

`app/actions/auth.ts`:

```ts
'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { verifyPin } from '@/src/lib/auth/pin';
import { createChildSession, clearChildSession } from '@/src/lib/auth/session';

const PinSchema = z.object({ pin: z.string().regex(/^\d{4,6}$/) });

export async function loginWithPin(formData: FormData): Promise<{ error?: string }> {
  const parsed = PinSchema.safeParse({ pin: formData.get('pin') });
  if (!parsed.success) return { error: 'PINは4〜6桁の数字です' };

  const supabase = createServiceClient();
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, pin_hash')
    .limit(1);

  if (error || !profiles || profiles.length === 0) {
    return { error: 'プロファイルが登録されていません' };
  }

  const profile = profiles[0]!;
  const ok = await verifyPin(parsed.data.pin, profile.pin_hash);
  if (!ok) return { error: 'PINが違います' };

  await createChildSession(profile.id);
  redirect('/');
}

export async function logoutChild() {
  await clearChildSession();
  redirect('/login');
}
```

- [ ] **Step 4: 型チェック**

Run: `npm run typecheck`
Expected: エラーなし。

- [ ] **Step 5: コミット**

```bash
git add scripts/ app/actions/auth.ts package.json
git commit -m "feat(auth): add child profile creation script and PIN login action"
```

---

## Task 12: 子PIN入力画面

**Files:**
- Create: `app/login/page.tsx`

- [ ] **Step 1: ログインページ実装**

`app/login/page.tsx`:

```tsx
import { loginWithPin } from '@/app/actions/auth';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-center text-2xl">PINを入力</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={async (formData) => {
            'use server';
            const result = await loginWithPin(formData);
            if (result?.error) {
              // redirect on error with query param
              const { redirect } = await import('next/navigation');
              redirect(`/login?error=${encodeURIComponent(result.error)}`);
            }
          }} className="space-y-4">
            <Input
              name="pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoFocus
              className="text-center text-3xl h-16 tracking-widest"
              placeholder="••••"
            />
            <ErrorDisplay searchParams={searchParams} />
            <Button type="submit" className="w-full h-14 text-lg">ログイン</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

async function ErrorDisplay({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  if (!params.error) return null;
  return <p className="text-sm text-red-600 text-center">{params.error}</p>;
}
```

- [ ] **Step 2: 動作確認**

Run: `npm run dev`
ブラウザで `http://localhost:3000/login` → PIN `1234` を入力 → `/` にリダイレクトされる（ただし `/` はまだ未実装なので404/既存デフォルトが出る）。

- [ ] **Step 3: 間違ったPINでエラー表示確認**

PIN `9999` を入力 → 「PINが違います」表示。

- [ ] **Step 4: コミット**

```bash
git add app/login/
git commit -m "feat(auth): add child PIN login page"
```

---

## Task 13: 子レイアウト（PIN gate）+ ホームページ

**Files:**
- Create: `app/(child)/layout.tsx`, `app/page.tsx`（上書き）

- [ ] **Step 1: 子レイアウト（PINセッション必須）**

`app/(child)/layout.tsx`:

```tsx
import { redirect } from 'next/navigation';
import { getChildSession } from '@/src/lib/auth/session';

export default async function ChildLayout({ children }: { children: React.ReactNode }) {
  const session = await getChildSession();
  if (!session) redirect('/login');
  return <>{children}</>;
}
```

- [ ] **Step 2: ホームページを `(child)` グループに移動**

`app/page.tsx` を削除し、`app/(child)/page.tsx` を作成:

```bash
rm app/page.tsx
```

`app/(child)/page.tsx`:

```tsx
import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';

export default async function HomePage() {
  const profileId = await getChildSession();
  const supabase = createServiceClient();

  const [{ data: profile }, { data: balance }] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', profileId!).single(),
    supabase.from('points_balance').select('balance').single(),
  ]);

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-bold text-center">
          {profile?.display_name ?? ''} さん、こんにちは！
        </h1>

        <Card>
          <CardHeader>
            <CardTitle>現在のポイント</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-5xl font-bold text-center">{balance?.balance ?? 0} pt</p>
          </CardContent>
        </Card>

        <Link href="/play">
          <Button className="w-full h-20 text-2xl">学習をはじめる</Button>
        </Link>
      </div>
    </main>
  );
}
```

- [ ] **Step 3: 動作確認**

Run: `npm run dev`
→ 未ログイン時 `/` → `/login` にリダイレクト
→ PIN `1234` でログイン → `/` で「テスト太郎 さん、こんにちは！」と「0 pt」が表示される

- [ ] **Step 4: コミット**

```bash
git add app/
git commit -m "feat: add child home page with PIN gate"
```

---

## Task 14: 親Supabase Auth + 管理画面の骨

**Files:**
- Create: `app/admin/layout.tsx`, `app/admin/login/page.tsx`, `app/admin/page.tsx`
- Modify: `app/actions/auth.ts`（親ログイン追加）

- [ ] **Step 1: 親ユーザーを作成**

Supabase Dashboard で `https://supabase.com/dashboard/project/<PROJECT_REF>/auth/users` を開く → "Add user" → "Create new user":
- Email: あなたのメールアドレス（または `parent@example.com`）
- Password: （自分で決める、忘れないように）
- Auto Confirm User: ON

- [ ] **Step 2: 親ログインページ**

`app/admin/login/page.tsx`:

```tsx
import { loginParent } from '@/app/actions/auth';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <Card className="w-full max-w-md">
        <CardHeader><CardTitle>親ログイン</CardTitle></CardHeader>
        <CardContent>
          <form action={loginParent} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">メール</Label>
              <Input id="email" name="email" type="email" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">パスワード</Label>
              <Input id="password" name="password" type="password" required />
            </div>
            {params.error && <p className="text-sm text-red-600">{params.error}</p>}
            <Button type="submit" className="w-full">ログイン</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
```

- [ ] **Step 3: 親ログインServer Action**

`app/actions/auth.ts` の末尾に追加:

```ts
import { createClient as createServerSupabaseClient } from '@/src/lib/supabase/server';

export async function loginParent(formData: FormData) {
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const { redirect } = await import('next/navigation');
    redirect(`/admin/login?error=${encodeURIComponent('ログインに失敗しました')}`);
  }
  const { redirect } = await import('next/navigation');
  redirect('/admin');
}

export async function logoutParent() {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  const { redirect } = await import('next/navigation');
  redirect('/admin/login');
}
```

- [ ] **Step 4: 親レイアウト（auth gate）**

`app/admin/layout.tsx`:

```tsx
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/src/lib/supabase/server';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  return (
    <div className="min-h-screen bg-slate-100">
      <nav className="bg-white border-b px-6 py-3 flex gap-6">
        <Link href="/admin" className="font-bold">管理</Link>
        <Link href="/admin/questions/new">問題登録</Link>
      </nav>
      <main className="p-6">{children}</main>
    </div>
  );
}
```

- [ ] **Step 5: 親ダッシュボード（最小）**

`app/admin/page.tsx`:

```tsx
import { createServiceClient } from '@/src/lib/supabase/service';

export default async function AdminDashboard() {
  const supabase = createServiceClient();
  const [{ count: questionCount }, { count: answerCount }, { data: balance }] = await Promise.all([
    supabase.from('questions').select('*', { count: 'exact', head: true }).eq('active', true),
    supabase.from('answer_records').select('*', { count: 'exact', head: true }),
    supabase.from('points_balance').select('balance').single(),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">ダッシュボード</h1>
      <ul className="grid gap-4 md:grid-cols-3">
        <li className="bg-white rounded p-4 shadow"><p className="text-sm text-slate-600">登録問題数</p><p className="text-3xl font-bold">{questionCount ?? 0}</p></li>
        <li className="bg-white rounded p-4 shadow"><p className="text-sm text-slate-600">総回答数</p><p className="text-3xl font-bold">{answerCount ?? 0}</p></li>
        <li className="bg-white rounded p-4 shadow"><p className="text-sm text-slate-600">現在ポイント</p><p className="text-3xl font-bold">{balance?.balance ?? 0}</p></li>
      </ul>
    </div>
  );
}
```

- [ ] **Step 6: 動作確認**

Run: `npm run dev`
→ `/admin` → `/admin/login` → Email+Pass → `/admin` で3枚のカードが表示される

- [ ] **Step 7: コミット**

```bash
git add app/admin/ app/actions/auth.ts
git commit -m "feat(admin): add parent auth and minimal dashboard"
```

---

## Task 15: 問題登録フォーム（親）

**Files:**
- Create: `app/admin/questions/new/page.tsx`
- Create: `app/actions/questions.ts`

- [ ] **Step 1: 問題登録Server Action**

`app/actions/questions.ts`:

```ts
'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient as createServerSupabaseClient } from '@/src/lib/supabase/server';

const QuestionSchema = z.object({
  topic_id: z.string().uuid(),
  stem: z.string().min(1),
  choices: z.array(z.string().min(1)).length(4),
  correct_index: z.coerce.number().int().min(0).max(3),
  difficulty: z.coerce.number().int().min(1).max(5),
  explanation: z.string().optional().default(''),
});

export async function createQuestion(formData: FormData) {
  // 親認証チェック
  const serverSupabase = await createServerSupabaseClient();
  const { data: { user } } = await serverSupabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const parsed = QuestionSchema.safeParse({
    topic_id: formData.get('topic_id'),
    stem: formData.get('stem'),
    choices: [
      formData.get('choice_0'),
      formData.get('choice_1'),
      formData.get('choice_2'),
      formData.get('choice_3'),
    ],
    correct_index: formData.get('correct_index'),
    difficulty: formData.get('difficulty'),
    explanation: formData.get('explanation') ?? '',
  });
  if (!parsed.success) {
    throw new Error('入力が不正です: ' + JSON.stringify(parsed.error.flatten()));
  }

  const supabase = createServiceClient();
  const { data: q, error } = await supabase
    .from('questions')
    .insert({
      topic_id: parsed.data.topic_id,
      stem: parsed.data.stem,
      choices: parsed.data.choices,
      correct_index: parsed.data.correct_index,
      difficulty: parsed.data.difficulty,
      explanation: parsed.data.explanation || null,
    })
    .select()
    .single();
  if (error || !q) throw error ?? new Error('insert failed');

  // 対応するSRSカードも作成（new state）
  await supabase.from('srs_cards').insert({ question_id: q.id });

  revalidatePath('/admin');
  redirect('/admin/questions/new?created=1');
}
```

- [ ] **Step 2: 問題登録フォームページ**

`app/admin/questions/new/page.tsx`:

```tsx
import { createQuestion } from '@/app/actions/questions';
import { createServiceClient } from '@/src/lib/supabase/service';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';

export default async function NewQuestionPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  const params = await searchParams;
  const supabase = createServiceClient();
  const { data: topics } = await supabase
    .from('topics')
    .select('id, name, subject:subjects(name)')
    .order('order_idx');

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">問題登録</h1>
      {params.created && <p className="text-green-600">作成しました ✓</p>}
      <form action={createQuestion} className="space-y-4 bg-white p-6 rounded shadow">
        <div className="space-y-2">
          <Label htmlFor="topic_id">トピック</Label>
          <select id="topic_id" name="topic_id" required className="w-full border rounded p-2">
            {topics?.map(t => (
              <option key={t.id} value={t.id}>
                {(t.subject as any)?.name ?? ''} / {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="stem">問題文</Label>
          <textarea id="stem" name="stem" required className="w-full border rounded p-2 min-h-24" />
        </div>
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="space-y-2">
            <Label htmlFor={`choice_${i}`}>選択肢 {i + 1}</Label>
            <Input id={`choice_${i}`} name={`choice_${i}`} required />
          </div>
        ))}
        <div className="space-y-2">
          <Label htmlFor="correct_index">正解（0-3）</Label>
          <Input id="correct_index" name="correct_index" type="number" min={0} max={3} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="difficulty">難易度（1-5）</Label>
          <Input id="difficulty" name="difficulty" type="number" min={1} max={5} required defaultValue={3} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="explanation">解説（任意）</Label>
          <textarea id="explanation" name="explanation" className="w-full border rounded p-2" />
        </div>
        <Button type="submit" className="w-full">登録</Button>
      </form>
    </div>
  );
}
```

- [ ] **Step 3: 動作確認**

Run: `npm run dev`
→ 親ログイン後 `/admin/questions/new` → フォーム入力（例: トピック「算数/数学 / 一般」、問題文「2+3=?」、選択肢 4,5,6,7、正解=1、難易度=1）→ 登録
→ ダッシュボードの「登録問題数」が1になる。

- [ ] **Step 4: コミット**

```bash
git add app/admin/questions/ app/actions/questions.ts
git commit -m "feat(admin): add question creation form"
```

---

## Task 16: 問題出題画面 + 回答送信Server Action

**Files:**
- Create: `app/(child)/play/page.tsx`, `app/(child)/play/play-client.tsx`
- Create: `app/actions/answer.ts`

- [ ] **Step 1: 回答送信Server Action**

`app/actions/answer.ts`:

```ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { calculatePoints } from '@/src/lib/points/calculate';
import { mapAnswerToFsrsRating } from '@/src/lib/srs/rating';

const AnswerSchema = z.object({
  question_id: z.string().uuid(),
  selected_index: z.number().int().min(0).max(3),
  response_ms: z.number().int().min(0).max(10 * 60_000),
});

export interface AnswerResult {
  is_correct: boolean;
  correct_index: number;
  explanation: string | null;
  earned_points: number;
}

export async function submitAnswer(input: unknown): Promise<AnswerResult> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');

  const parsed = AnswerSchema.safeParse(input);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { data: q, error: qErr } = await supabase
    .from('questions')
    .select('id, correct_index, difficulty, explanation, active')
    .eq('id', parsed.data.question_id)
    .single();
  if (qErr || !q || !q.active) throw new Error('QUESTION_NOT_FOUND');

  const is_correct = q.correct_index === parsed.data.selected_index;
  const srs_rating = mapAnswerToFsrsRating({
    isCorrect: is_correct,
    responseMs: parsed.data.response_ms,
  });

  // ストリーク（MVP: 0固定、Phase 3で本格実装）
  const { data: streak } = await supabase.from('streaks').select('current_days').single();
  const streakDays = streak?.current_days ?? 0;

  const earned = is_correct ? calculatePoints({ difficulty: q.difficulty, streakDays }) : 0;

  // answer_records挿入
  const { data: ans, error: ansErr } = await supabase
    .from('answer_records')
    .insert({
      question_id: q.id,
      selected_index: parsed.data.selected_index,
      is_correct,
      response_ms: parsed.data.response_ms,
      srs_rating,
    })
    .select()
    .single();
  if (ansErr || !ans) throw ansErr ?? new Error('answer insert failed');

  // points_ledger挿入（正解時のみ）
  if (is_correct && earned > 0) {
    await supabase.from('points_ledger').insert({
      delta: earned,
      reason: 'correct_answer',
      ref_id: ans.id,
    });
  }

  revalidatePath('/');

  return {
    is_correct,
    correct_index: q.correct_index,
    explanation: q.explanation,
    earned_points: earned,
  };
}
```

**注意:** FSRS updating（srs_cards stability/difficulty等）は次のプラン（Phase 3）で実装。今回は `srs_rating` を `answer_records` に記録するのみ。

- [ ] **Step 2: 出題画面 Server Component（問題を1件取得）**

`app/(child)/play/page.tsx`:

```tsx
import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { PlayClient } from './play-client';
import { Card, CardContent } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';

export default async function PlayPage() {
  const supabase = createServiceClient();

  // 最も単純な出題戦略（Phase 3でキュー構築に差し替え）: 未回答の問題を1件、なければランダム
  const { data: question } = await supabase
    .from('questions')
    .select('id, stem, choices, difficulty')
    .eq('active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!question) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <Card className="mx-auto max-w-md">
          <CardContent className="p-8 text-center space-y-4">
            <p className="text-xl">まだ問題が登録されていません</p>
            <Link href="/"><Button>ホームへ戻る</Button></Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4">
      <PlayClient
        question={{
          id: question.id,
          stem: question.stem,
          choices: question.choices as string[],
        }}
      />
    </main>
  );
}
```

- [ ] **Step 3: 出題画面 Client Component**

`app/(child)/play/play-client.tsx`:

```tsx
'use client';

import { useState, useEffect, useTransition } from 'react';
import Link from 'next/link';
import { submitAnswer, type AnswerResult } from '@/app/actions/answer';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';

interface Props {
  question: { id: string; stem: string; choices: string[] };
}

export function PlayClient({ question }: Props) {
  const [startedAt] = useState(() => Date.now());
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSelect = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    const responseMs = Date.now() - startedAt;
    startTransition(async () => {
      try {
        const r = await submitAnswer({
          question_id: question.id,
          selected_index: idx,
          response_ms: responseMs,
        });
        setResult(r);
      } catch (e) {
        alert('エラーが発生しました: ' + (e as Error).message);
      }
    });
  };

  if (result) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <div className={`text-6xl ${result.is_correct ? 'text-green-600' : 'text-red-600'}`}>
              {result.is_correct ? '◯' : '✕'}
            </div>
            <p className="text-2xl font-bold">
              {result.is_correct ? `+${result.earned_points} pt` : 'ざんねん...'}
            </p>
            {!result.is_correct && (
              <p>正解は: <span className="font-bold">{question.choices[result.correct_index]}</span></p>
            )}
            {result.explanation && (
              <div className="bg-slate-100 p-4 rounded text-left">
                <p className="text-sm text-slate-600 mb-1">解説</p>
                <p>{result.explanation}</p>
              </div>
            )}
            <div className="flex gap-4 justify-center pt-4">
              <Link href="/"><Button variant="outline">ホーム</Button></Link>
              <Link href="/play"><Button>次の問題</Button></Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardContent className="p-6 md:p-8">
          <p className="text-xl md:text-2xl leading-relaxed">{question.stem}</p>
        </CardContent>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        {question.choices.map((c, i) => (
          <Button
            key={i}
            size="lg"
            variant="outline"
            disabled={selected !== null || isPending}
            onClick={() => handleSelect(i)}
            className={`h-20 text-lg md:text-xl whitespace-normal ${
              selected === i ? 'ring-2 ring-blue-500' : ''
            }`}
          >
            {c}
          </Button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: 動作確認**

Run: `npm run dev`
1. 子PIN `1234` でログイン → `/` でポイント表示
2. 「学習をはじめる」→ `/play` で問題と4択が表示される
3. 正解を選ぶ → 「+1 pt」表示
4. 「次の問題」→ 再度出題（MVPでは同じ問題が出る可能性あり）
5. ホームに戻る → ポイントが1ptに増えている

- [ ] **Step 5: 型チェック + Lint**

```bash
npm run typecheck
npm run lint
```

Expected: エラーなし。

- [ ] **Step 6: コミット**

```bash
git add app/
git commit -m "feat: first milestone - answer question and earn point"
```

---

## Task 17: E2Eテスト「1問回答→1pt獲得」

**Files:**
- Create: `playwright.config.ts`
- Create: `tests/e2e/first-milestone.spec.ts`
- Create: `tests/e2e/fixtures/setup.ts`

- [ ] **Step 1: Playwright設定**

`playwright.config.ts`:

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
```

- [ ] **Step 2: E2E用のテストデータ準備スクリプト**

`tests/e2e/fixtures/setup.ts`:

```ts
import { createServiceClient } from '@/src/lib/supabase/service';

export async function resetForE2E() {
  const supabase = createServiceClient();
  // answer_records, points_ledger は全削除
  await supabase.from('answer_records').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('points_ledger').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  // テスト問題を確実に1件作成（算数トピック想定）
  const { data: topic } = await supabase
    .from('topics')
    .select('id, subject:subjects!inner(name)')
    .eq('subject.name', '算数/数学')
    .limit(1)
    .single();
  if (!topic) throw new Error('算数トピックが見つからない（seedを確認）');
  // 既存のテスト用問題を削除
  await supabase.from('questions').delete().eq('stem', 'E2E: 2+3=?');
  const { data: q } = await supabase
    .from('questions')
    .insert({
      topic_id: topic.id,
      stem: 'E2E: 2+3=?',
      choices: ['4', '5', '6', '7'],
      correct_index: 1,
      difficulty: 1,
    })
    .select()
    .single();
  if (q) await supabase.from('srs_cards').insert({ question_id: q.id });
}
```

- [ ] **Step 3: E2Eテスト**

`tests/e2e/first-milestone.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { resetForE2E } from './fixtures/setup';

test.beforeEach(async () => {
  await resetForE2E();
});

test('子供がPINでログインし、1問回答して1ptを獲得する', async ({ page }) => {
  // 1. ログイン
  await page.goto('/login');
  await page.fill('input[name="pin"]', '1234');
  await page.click('button[type="submit"]');

  // 2. ホーム画面でポイント0を確認
  await expect(page).toHaveURL('/');
  await expect(page.getByText('0 pt')).toBeVisible();

  // 3. 学習を開始
  await page.getByRole('link', { name: /学習をはじめる/ }).click();
  await expect(page).toHaveURL('/play');

  // 4. 問題が表示される
  await expect(page.getByText('E2E: 2+3=?')).toBeVisible();

  // 5. 正解を選択（選択肢インデックス1 = "5"）
  await page.getByRole('button', { name: '5' }).click();

  // 6. 正解フィードバック + 1pt表示
  await expect(page.getByText('◯')).toBeVisible();
  await expect(page.getByText('+1 pt')).toBeVisible();

  // 7. ホームに戻ってポイント1を確認
  await page.getByRole('link', { name: 'ホーム' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('1 pt')).toBeVisible();
});
```

- [ ] **Step 4: 実行**

Run: `npx playwright test --reporter=list`
Expected: 1 passed.

失敗する場合:
- dev serverが立ち上がっていない → `playwright.config.ts` の `webServer` を確認
- Supabaseローカルが落ちている → `supabase status` で確認、落ちていれば `supabase start`

- [ ] **Step 5: コミット**

```bash
git add playwright.config.ts tests/e2e/
git commit -m "test: add E2E for first milestone"
```

---

## Task 18: 仕上げ - 環境変数・README・Vercelデプロイ準備

**Files:**
- Modify: `README.md`
- Create: `.vercelignore`

- [ ] **Step 1: READMEを更新**

`README.md` を以下で上書き:

```markdown
# Rangaku - 子供向け継続学習アプリ

iPad向けPWA。Next.js + Supabase + Vercel。

## セットアップ

1. `npm install`
2. Supabaseクラウドプロジェクト作成（https://supabase.com/dashboard）
3. `supabase login && supabase link --project-ref <ref>`
4. `cp .env.local.example .env.local` して Project URL + anon key + service_role key + project ref を埋める
5. `supabase db push`（マイグレーション適用）
6. Supabase Dashboard SQL Editor で `supabase/seed.sql` を実行
7. `npx tsx --env-file=.env.local scripts/create-child.ts "子の名前" 1234`（PIN登録）
8. Supabase Dashboard → Authentication → 親ユーザー追加
9. `npm run dev` → http://localhost:3000

## よく使うコマンド

- `npm run dev` — 開発サーバー起動
- `npm test` — ユニットテスト
- `npm run test:e2e` — E2Eテスト
- `npm run typecheck` — 型チェック
- `supabase db push` — 新しいマイグレーションをクラウドDBに反映
- `supabase gen types typescript --linked > src/types/db.ts` — DB型再生成

## ルート構成

- `/login` — 子PIN入力
- `/` — 子ホーム
- `/play` — 問題出題
- `/admin/login` — 親ログイン
- `/admin` — 親ダッシュボード
- `/admin/questions/new` — 問題登録

## 次のフェーズ

現在はPhase 1+2（Foundation + First Milestone）のみ。
次プラン: SRSキュー構築、デイリーミッション、ストリーク、報酬カタログ、親ダッシュボードの可視化。
設計書: `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`
```

- [ ] **Step 2: .vercelignore**

`.vercelignore`:

```
supabase/
tests/
docs/
.omc/
```

- [ ] **Step 3: 全体確認**

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
```

Expected: すべてpass。

- [ ] **Step 4: コミット**

```bash
git add README.md .vercelignore
git commit -m "docs: add README and vercel ignore"
```

---

## 完了条件（Phase 1+2）

- [x] `npm run dev` で起動
- [x] 子PIN `1234` でログイン、ホーム画面でポイント表示
- [x] `/play` で問題を表示、4択で回答可能
- [x] 正解すると難易度に応じたポイントが加算（`points_ledger`に記録）
- [x] ホームでポイントが増えている
- [x] 親は `/admin/login` でSupabase Auth、`/admin/questions/new` で問題登録
- [x] ユニットテスト全pass
- [x] E2Eテスト `first-milestone.spec.ts` 全pass
- [x] `npm run typecheck` エラーなし

## 次のプランで扱う内容

1. デイリーミッションのキュー構築（`buildDailyQueue` 純粋関数 + テスト）
2. FSRS本格統合（ts-fsrsで `srs_cards` のstability/difficulty/due_at更新）
3. ストリーク計算（完遂日の記録、`current_days`更新、freeze_tokens消費）
4. ストリーク/ミッション完遂ボーナス付与
5. 報酬カタログCRUD + 交換申請 + 親承認フロー
6. 親ダッシュボードの可視化（苦手分野/学習量/在庫）
7. CSV/JSONバルクインポート
8. PWA manifest + iPad対応の仕上げ
9. ダークモード + フォントサイズ切替
10. Vercel本番デプロイ + Supabaseクラウドプロジェクト移行
