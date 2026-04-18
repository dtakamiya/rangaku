# Phase 3: SRS + デイリーキュー 設計書

**作成日**: 2026-04-18
**ステータス**: 設計承認済み、実装計画待ち
**親設計書**: `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`
**前提プラン**: `docs/superpowers/plans/2026-04-18-kids-learning-app-phase1-first-milestone.md`（Phase 1+2完了）

---

## 1. スコープ

本 Phase で実装するもの:

- デイリーミッションのキュー構築（初回固定・resume対応）
- FSRS本格統合（`srs_cards` の stability/difficulty/due_at 更新）
- ストリーク計算（freeze_tokens + 月次自動付与 + 週次皆勤ボーナス）
- ミッション完遂ボーナス（+10pt）
- 完遂後の「おまけ学習」モード
- UI: ホーム進捗表示、`/play` 進捗バー、完了画面、親ダッシュボードの今日状態

本 Phase で実装しないもの（次以降のプランで扱う）:

- 報酬カタログ・交換申請・親承認フロー（Phase 4）
- 親ダッシュボードの可視化（苦手/学習量/在庫の3ビュー、CSV出力）（Phase 5）
- PWA manifest、ダークモード、フォントサイズ切替（Phase 6）
- 問題の苦手トピック傾斜（Phase 5で可視化後に判断）
- CSV/JSONバルクインポート（Phase 5）

---

## 2. 前提となる決定事項

ブレスト結果（確定事項）:

| トピック | 決定 | 備考 |
|---|---|---|
| ミッションのresume方式 | **初回固定** | `daily_missions.question_ids jsonb` に20問のUUIDを保持。途中離脱しても次回アクセスで残りを継続。 |
| キュー構築アルゴリズム | due優先70% + 新規ランダム30% + シャッフル | 新規の苦手トピック傾斜はPhase 5以降。 |
| ストリーク評価タイミング | **アクセス時の遅延評価** | cron不使用。ホームアクセス時に前回達成日との差分を計算し、freeze消費 or リセット。 |
| 月次freeze_token付与 | 遅延評価に同梱 | 月が変わったことを検知した最初のアクセスで +1（上限2）。 |
| ミッション完遂ボーナス | **20問目の回答Server Action内で付与** | 完了画面を見ずに閉じても失われない。 |
| 週次皆勤ボーナス | ミッション完遂時に今週達成日数をカウント→7で +50pt | 同週の二重付与防止に `streaks.last_weekly_bonus_week` を使う。 |
| 在庫不足 | **target_count を動的縮小** | 全在庫が20未満なら `min(20, available)` で作成。0なら「問題がありません」。 |
| 完遂後の追加学習 | 「おまけ学習」モード | `/play?bonus=1` でランダム1問。`daily_mission_id = null` で記録。基本ポイントのみ、ミッション/ストリーク更新なし。 |

---

## 3. データモデル変更

新規マイグレーション `supabase/migrations/20260418000002_phase3_srs.sql`:

```sql
-- ミッションの question_ids（初回固定キュー）
alter table daily_missions
  add column question_ids jsonb not null default '[]'::jsonb;

-- 週次ボーナス重複防止
alter table streaks
  add column last_weekly_bonus_week text;  -- ISO週キー "2026-W16"

-- freeze_token 月次付与の冪等性
alter table streaks
  add column last_freeze_grant_month text; -- "2026-04"
```

既存テーブルは変更しない。`points_ledger.reason` の想定値に以下を追加:

- `correct_answer`（既存）
- `mission_complete`（新規、+10pt）
- `weekly_perfect`（新規、+50pt）

---

## 4. モジュール分割

```
src/lib/
├─ daily/
│  ├─ buildQueue.ts             # 純粋関数: due + new → question_id[]
│  └─ getOrCreateMission.ts     # DB: 今日のdaily_missions 取得 or 作成
├─ srs/
│  ├─ rating.ts                 # 既存（Phase 2）
│  └─ scheduler.ts              # ts-fsrs wrapper: rating → 次 stability/difficulty/due_at
├─ streak/
│  ├─ evaluate.ts               # 純粋関数: 現状態 + 日付 → 次状態
│  ├─ update.ts                 # DB: ミッション完遂時のストリーク更新
│  └─ lazyCheck.ts              # アクセス時の遅延評価（日跨ぎ + 月次freeze付与）
└─ bonus/
   └─ weekly.ts                 # 純粋関数: 週完遂日数 + last_weekly_bonus_week → +50判定
```

**設計原則:**

- DB非依存のロジックは純粋関数として `src/lib/**` に配置、Vitestでカバレッジ高めに。
- DB書込みを伴う関数は suffix なしで `src/lib/**/*.ts` に配置し、Server Actions から呼ぶ。
- Service Role経由の書込みだけが `daily_missions` / `streaks` / `srs_cards` / `points_ledger` に触れる。

---

## 5. コア関数シグネチャ

### 5.1 `buildQueue` — 純粋関数

```ts
export interface BuildQueueInput {
  dueCards: { question_id: string; due_at: string }[]; // due_at昇順
  newQuestionIds: string[];
  target: number;                                       // 20デフォルト
  shuffle: <T>(arr: T[]) => T[];                        // 注入（テストでidentity関数を渡す）
}

export interface BuildQueueOutput {
  questionIds: string[];   // 最終キュー順
  effectiveTarget: number; // 動的縮小後の数
}

export function buildQueue(input: BuildQueueInput): BuildQueueOutput;
```

**ロジック:**
1. `dueLimit = ceil(target * 0.7)`、`newLimit = target - dueLimit`
2. dueCards から先頭 `dueLimit` 件、newQuestionIds から先頭 `newLimit` 件を取る
3. 合計が target 未満なら、残プールから補充（dueが余ればdue、なければnew）
4. それでも足りなければ `effectiveTarget` をその数に縮小
5. `shuffle` で順序ランダム化

### 5.2 `srs/scheduler.ts` — ts-fsrs wrapper

```ts
import { FSRS, Card, Rating } from 'ts-fsrs';

export interface NextCardInput {
  current: {
    stability: number;
    difficulty: number;
    due_at: string | null;
    last_review_at: string | null;
    reps: number;
    lapses: number;
    state: number; // 0=new, 1=learning, 2=review, 3=relearning
  };
  rating: 1 | 2 | 3 | 4;
  now: Date;
}

export interface NextCardOutput {
  stability: number;
  difficulty: number;
  due_at: string;
  last_review_at: string;
  reps: number;
  lapses: number;
  state: number;
}

export function scheduleNext(input: NextCardInput): NextCardOutput;
```

ts-fsrs のデフォルトパラメータを使用。`FSRS` インスタンスはモジュール内でシングルトン。

### 5.3 `streak/evaluate.ts` — 純粋関数

```ts
export interface StreakState {
  current_days: number;
  longest_days: number;
  last_completed_date: string | null;   // ISO date
  freeze_tokens: number;
  last_freeze_grant_month: string | null;
}

export interface EvaluateInput {
  state: StreakState;
  today: string;      // "YYYY-MM-DD" JST
  thisMonth: string;  // "YYYY-MM" JST
}

export interface EvaluateOutput {
  state: StreakState;
  freezeConsumed: number;   // 今回消費したfreeze数（UI通知用）
  grantedFreeze: boolean;   // 今月分を付与したか
}

export function evaluateStreak(input: EvaluateInput): EvaluateOutput;
```

**ロジック:**
1. `last_freeze_grant_month != thisMonth` なら `freeze_tokens = min(freeze_tokens + 1, 2)` + `last_freeze_grant_month = thisMonth`（grantedFreeze=true）
2. `last_completed_date` が null なら何もしない
3. `diff = today - last_completed_date`（日数）
4. `diff == 0 || diff == 1`: 変化なし
5. `diff > 1`: 空いた日数は `diff - 1`
   - `freeze_tokens >= diff - 1`: freeze消費（`freeze_tokens -= diff - 1`、freezeConsumed更新）
   - それ未満: `current_days = 0`、`freeze_tokens = 0`

**完遂処理（別関数 `streak/update.ts`）:**
- `last_completed_date != today` の時のみ `current_days += 1`、`longest_days = max(longest, current_days)`、`last_completed_date = today`

### 5.4 `bonus/weekly.ts` — 純粋関数

```ts
export interface WeeklyBonusInput {
  completedDatesThisWeek: string[];  // ISO date の配列（本日含む）
  last_weekly_bonus_week: string | null;
  currentWeekKey: string;             // "2026-W16"
}

export interface WeeklyBonusOutput {
  award: boolean;
  nextLastWeek: string | null;
}

export function checkWeeklyBonus(input: WeeklyBonusInput): WeeklyBonusOutput;
```

**ロジック:** `completedDatesThisWeek.length === 7 && last_weekly_bonus_week !== currentWeekKey` なら award=true、nextLastWeek=currentWeekKey。

---

## 6. Server Actions の変更

### 6.1 `submitAnswer`（拡張）

Phase 2 の実装を以下に拡張:

```
1. セッション確認、Zodバリデーション（既存）
2. question を取得（既存）
3. is_correct 判定、srs_rating 計算（既存）
4. [新規] 今日のミッションを取得 or 作成（getOrCreateMission）
   - bonus=true の場合はスキップ
5. [新規] srs_cards の次状態を計算し UPDATE (scheduleNext)
6. answer_records INSERT（daily_mission_id セット or null）
7. 正解なら points_ledger INSERT（correct_answer）
8. [新規] bonus=false の場合:
   a. daily_missions.completed_count += 1
   b. 達成判定（completed_count == target_count かつ completed_at is null）
      i. completed_at = now()
      ii. points_ledger INSERT（mission_complete, +10pt）
      iii. streaks を更新（last_completed_date != today の場合）
      iv. 週次判定: 今週の完遂日を集計し checkWeeklyBonus → true なら +50pt + last_weekly_bonus_week 更新
9. revalidatePath('/')
10. 返却: AnswerResult { is_correct, correct_index, explanation, earned_points, is_mission_complete, mission_bonus, weekly_bonus, streak_days }
```

**トランザクション:** すべての書込みを `supabase.from(...).insert/update` で逐次実行（Supabaseはトランザクションを直接サポートしないため、冪等性と順序で担保。失敗しても `answer_records` は残る前提で、後段はベストエフォート）。

### 6.2 `evaluateStreakOnAccess`（新規）

ホームページの Server Component 内で呼ぶ:

```ts
export async function evaluateStreakOnAccess(): Promise<{
  freezeConsumed: number;
  grantedFreeze: boolean;
}>;
```

- Service Role で `streaks` を取得
- JSTで今日/今月を計算
- `evaluateStreak` を呼び、差分を `streaks` に UPDATE
- UI側では `searchParams` を介さず、戻り値を使って通知表示

### 6.3 `getTodayMission`（新規、Server Componentから使う）

- 今日の `daily_missions` を返す。未作成なら `null`
- 進捗表示やPlay初回作成判定に使う

### 6.4 `ensureTodayMission`（新規、Server Action）

- `/play` の Server Component から呼ぶ
- 未作成なら `buildQueue` でキューを作り INSERT
- 既存なら返す
- 在庫0なら `null` を返し、UI側で「問題がありません」を表示

---

## 7. UI変更

### 7.1 `/` ホーム

**Server Component（`app/(child)/page.tsx`）変更:**

- 既存: 名前、現在ポイント、学習ボタン
- 追加:
  - `evaluateStreakOnAccess` 呼び出し（副作用あり）→ freeze消費/付与通知
  - `getTodayMission` で今日の状態取得:
    - null: 「学習をはじめる」（既存）
    - `completed_at == null`: 「つづきをやる `X/Y`」
    - `completed_at != null`: 「おまけ学習」
  - ストリーク表示（`current_days > 0` のみ）: `🔥 N日連続`
  - freeze通知: Server Actionの戻り値を使って Alert 表示
    - `freezeConsumed > 0`: `❄ X日ぶんのfreezeを使ったよ（残り Y個）`
    - `grantedFreeze`: `❄ 今月のfreezeを1個もらったよ（合計 Y個）`

### 7.2 `/play`

**Server Component（`app/(child)/play/page.tsx`）変更:**

- 既存: 最新問題を1件取得して渡す
- 変更:
  - クエリ `?bonus=1` の有無で分岐
  - 通常: `ensureTodayMission` 呼び出し、`completed_count == target_count && completed_at` なら `/play/complete` へリダイレクト、そうでなければ `question_ids[completed_count]` を取得
  - bonus: `srs_cards` を無視して `questions` からランダム1件
  - 渡すprops: `{ question, progress: {current, total} | null }`

**Client Component（`play-client.tsx`）変更:**

- 上部に進捗バー `3 / 20` or `おまけ学習`
- 回答後の「次の問題」ボタン:
  - 通常かつ `is_mission_complete==true`: `/play/complete` へ
  - 通常かつ未達: `/play` へ再遷移（Server Componentで `completed_count` 更新済み）
  - bonus: `/play?bonus=1` へ

### 7.3 `/play/complete`（新規）

**Server Component:**

- 当日の `daily_missions` と `points_ledger`（当日分、reason別）を取得
- `completed_at == null` なら `/play` へリダイレクト（不正アクセス防止）

**表示内容:**

- 「今日のぶんおわった！」
- 獲得pt内訳:
  - 正解ポイント計: Σ correct_answer
  - ミッションボーナス: +10 pt
  - 週次ボーナス: +50 pt（該当時のみ）
- ストリーク状態: `🔥 N日連続達成`
- ボタン: `ホーム` / `おまけ学習`

### 7.4 `/admin` ダッシュボード拡張

既存の3カード（登録問題数・総回答数・現在ポイント）に追加:

- 今日のミッション: `未開始` or `進行中 X/Y` or `完遂 ✓`
- ストリーク: `🔥 N日（freeze: Y個）`

---

## 8. データフロー（まとめ）

```
ホーム /:
  session → evaluateStreakOnAccess → getTodayMission → render

/play 初回:
  session → ensureTodayMission (作成) → render 問題[0]

/play N問目:
  session → ensureTodayMission (既存) → render 問題[completed_count]

submitAnswer (通常):
  answer_records INSERT
  → srs_cards UPDATE
  → points_ledger INSERT (correct_answer, 正解時)
  → daily_missions.completed_count++
  → [完遂] completed_at=now, +10pt, streaks更新, 週次判定で +50pt

submitAnswer (bonus):
  answer_records INSERT (daily_mission_id=null)
  → srs_cards UPDATE
  → points_ledger INSERT (correct_answer, 正解時)

/play/complete:
  当日ミッション + 当日台帳 → 内訳表示
```

---

## 9. テスト戦略

### 9.1 ユニットテスト（Vitest）

| テストファイル | ケース数 | 観点 |
|---|---|---|
| `tests/unit/build-queue.test.ts` | 7 | due優先、70/30比率、target超過切り詰め、在庫不足の動的縮小、due/new両方空、shuffle注入で順序再現、effectiveTarget |
| `tests/unit/srs-scheduler.test.ts` | 5 | new→learning遷移、正答でstability増加、誤答でlapses++、due_atが過去にならない、state遷移の整合性 |
| `tests/unit/streak-evaluate.test.ts` | 8 | 0日目、連続+1、1日空き+freeze有→消費、1日空き+freeze無→0、複数日空きで複数freeze消費、freeze不足で0リセット、月跨ぎで付与、上限2 |
| `tests/unit/weekly-bonus.test.ts` | 4 | 7日完遂でaward、6日で不可、同週2回目は不可、週キー移行で再付与可 |

### 9.2 統合テスト（Vitest + クラウドSupabase）

`tests/integration/submit-answer.test.ts`:

- テスト前に `answer_records`/`points_ledger`/`daily_missions`/`streaks` をクリーンアップ
- 20問分の問題を作成
- `submitAnswer` を20回呼ぶ（すべて正解）
- 検証:
  - `daily_missions.completed_at != null`
  - `points_ledger` に `mission_complete` が1件
  - `streaks.current_days == 1`
  - 週次ボーナスの有無（週キーに応じて）

### 9.3 E2Eテスト（Playwright）

`tests/e2e/daily-mission.spec.ts`:

1. PIN login → ホームで `0/20`
2. `/play` で1問回答 → ホームで `1/20` 表示
3. (fixture) スクリプトで残19問を直接 `submitAnswer` 呼び出しで完遂
4. ホーム再訪 → `🔥 1日連続` + 「おまけ学習」ボタン + ポイント反映

既存 `first-milestone.spec.ts` は一部書き換え（ホーム画面表示が変わるため）。

---

## 10. タイムゾーンの扱い

- アプリ内の「今日」「今月」「週キー」は常に `Asia/Tokyo` で計算する
- ヘルパー `src/lib/time/jst.ts`（純粋関数）を用意:
  - `todayJst(now: Date): string` → `"YYYY-MM-DD"`
  - `monthJst(now: Date): string` → `"YYYY-MM"`
  - `isoWeekJst(now: Date): string` → `"YYYY-Www"`

DBは `timestamptz`（UTC）で保持、比較時はJSTに揃えてから文字列比較する。

---

## 11. エラーハンドリング

- `submitAnswer` は既存通り例外を投げ、Client の `try/catch` で `alert` 表示（後続プランで改善）
- Server Action 失敗時でも `answer_records` は先に書くので学習ログは残る
- `srs_cards` UPDATE 失敗はログのみ、`daily_missions` 更新失敗も同様（次回の整合性修正は手動、MVPでは許容）
- `evaluateStreakOnAccess` は失敗しても UI は描画を続ける（通知を諦めるだけ）

---

## 12. 完了条件

- 5つの純粋関数すべてに単体テストがあり、すべてpass
- 統合テスト `submit-answer` がクラウドSupabaseに対してpass
- E2E `daily-mission.spec.ts` がpass
- 既存 E2E `first-milestone.spec.ts` が（UI変更に追随した修正後）pass
- `npm run typecheck` エラーなし
- 手動確認:
  - 子がPINログイン→20問回答→完遂画面でボーナス表示
  - 翌日アクセスで `🔥 2日連続`
  - 1日サボり+freezeありで消費通知
  - 1日サボり+freezeなしで `🔥 0日` リセット
  - 親ダッシュボードに今日ミッション状態・freeze残量が表示
