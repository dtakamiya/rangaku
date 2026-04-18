# 子供向け継続学習アプリ 設計書

**作成日**: 2026-04-18
**ステータス**: 設計承認済み、実装計画待ち
**対象**: 1人の子供（小学校高学年〜高校生、9年間利用想定）のパーソナル学習アプリ

---

## 1. 前提・要件サマリ

| 項目 | 決定事項 |
|---|---|
| 利用者 | 1人の子供（小4〜高3、9年間想定）+ 親1名 |
| 科目 | 5科目横断（国算英理社） |
| コンテンツ | 親がLLMで問題を生成し、アプリに登録 |
| 学習ループ | デイリーミッション + SRS（間隔反復）復習 |
| 問題形式 | 4択MCQのみ（MVP） |
| デバイス | iPad（PWA、Safari前提） |
| 報酬 | 現実報酬のカタログ方式、親の承認制、難易度重み + ストリークボーナス |
| 認証 | 子=PIN、親=Supabase Auth（別URL） |
| オフライン | 不要（常時オンライン前提） |
| スタック | Next.js (App Router) + Supabase + Vercel |

### 設計方針

- **ミニマルMVP優先**: 継続利用されるかの検証が最優先。ゲーミフィケーション装飾は段階的に追加。
- **科学的根拠のあるコア**: SRSは FSRS（Free Spaced Repetition Scheduler）を採用。
- **ポイント改ざん防止**: ポイント台帳はServer Actionsのみから書込可能。子セッションは直接書込禁止。
- **YAGNI**: バッジ・アバター・複数子供対応・ネイティブアプリ化などは除外。

---

## 2. アーキテクチャ

### 2.1 ハイレベル構成

```
┌─────────────────────────────────────────────────┐
│  iPad (PWA / Safari)                            │
│  ├─ /       (子供学習画面, PIN認証)             │
│  └─ /admin  (親管理画面, Supabase Auth)         │
└──────────────┬──────────────────────────────────┘
               │ HTTPS
               ▼
┌─────────────────────────────────────────────────┐
│  Vercel (Next.js App Router, TypeScript)        │
│  ├─ Server Components + Server Actions          │
│  ├─ Route Handlers (API)                        │
│  └─ Middleware (Supabase SSR認証, RLS連携)      │
└──────────────┬──────────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────────┐
│  Supabase                                       │
│  ├─ Postgres (データ本体, RLS)                  │
│  ├─ Auth (親アカウント)                         │
│  └─ Storage (将来的な画像対応時に使用)          │
└─────────────────────────────────────────────────┘
```

### 2.2 技術選定

| レイヤー | 採用 | 理由 |
|---|---|---|
| Framework | Next.js 15+ (App Router) | Vercel標準、Server Actions でDB書込がシンプル |
| 言語 | TypeScript (strict mode) | 型安全、SRSロジックの複雑さに耐える |
| UI | Tailwind CSS + shadcn/ui | iPad向け大きめタップUIが組みやすい |
| 状態管理 | Server Components中心、クライアントはZustand（セッション内のみ） | グローバル状態最小化 |
| DB/Auth | Supabase | 要件通り。RLSで親/子の権限分離を担保 |
| SRSアルゴリズム | FSRS (ts-fsrs パッケージ) | 科学的根拠、TypeScript実装あり |
| バリデーション | Zod | Server Actions境界で必須 |
| PWA | `manifest.webmanifest` + 最小Service Worker | iPad ホーム画面追加対応 |
| テスト | Vitest（ユニット・統合）+ Playwright（E2E） | SRSロジックはユニットテスト厚め |

### 2.3 セキュリティの基本方針

- **ポイント改ざん防止**: ポイント増減はServer Actions経由のみ。子画面からの直接UPDATEはRLSで禁止。
- **報酬承認フロー**: 交換申請は子側、承認は親側。承認時まではポイント消費されない。
- **PIN**: 子のPINはサーバー側でハッシュ検証（bcrypt）、セッションCookieで維持。デバイス信頼前提なので強度は中程度でOK。
- **Service Role Key**: Server Actionsのみで使用、クライアントに一切露出させない。

---

## 3. データモデル

### 3.1 ER概要

```
profiles (1)──┬──(n) answer_records
              ├──(1) streaks
              ├──(n) points_ledger
              └──(n) redemption_requests

subjects (1)──(n) topics (1)──(n) questions (1)──(n) srs_cards
                                             └──(n) answer_records

reward_catalog (1)──(n) redemption_requests
```

### 3.2 テーブル定義

```sql
-- 子供プロファイル（MVPでは1行のみ、拡張性のためテーブル化）
profiles
  id          uuid PK
  display_name text
  pin_hash    text           -- bcryptハッシュ
  created_at  timestamptz

-- 5科目固定 + トピック階層
subjects        (id, name, order_idx)                    -- 国算英理社
topics          (id, subject_id FK, name, order_idx)     -- 例: 数学 > 2次関数

-- 問題（4択MCQ）
questions
  id            uuid PK
  topic_id      FK
  stem          text          -- 問題文
  choices       jsonb         -- ["選択肢1", "選択肢2", "選択肢3", "選択肢4"]
  correct_index int           -- 0-3
  difficulty    int           -- 1-5（ポイント重みに使用）
  explanation   text          -- 解説（任意）
  active        bool DEFAULT true    -- ソフトデリート
  created_at    timestamptz

-- FSRSカード状態（問題ごとに1行）
srs_cards
  id              uuid PK
  question_id     FK UNIQUE
  stability       float
  difficulty      float
  due_at          timestamptz   -- 次回出題予定
  last_review_at  timestamptz
  reps            int
  lapses          int
  state           smallint      -- FSRSのnew/learning/review/relearning

-- 回答記録
answer_records
  id                uuid PK
  question_id       FK
  selected_index    int
  is_correct        bool
  response_ms       int
  srs_rating        smallint      -- FSRSの1-4
  answered_at       timestamptz
  daily_mission_id  FK NULL       -- デイリー由来か

-- デイリーミッション
daily_missions
  id               uuid PK
  date             date UNIQUE   -- 1日1行
  target_count     int           -- 例: 20問
  completed_count  int
  completed_at     timestamptz NULL

-- ストリーク
streaks
  id                    uuid PK
  current_days          int
  longest_days          int
  last_completed_date   date
  freeze_tokens         int DEFAULT 0  -- 自動streak freeze用トークン。月初に1個自動付与（上限2個）

-- ポイント台帳（増減をイミュータブルに記録）
points_ledger
  id          uuid PK
  delta       int           -- +獲得 / -交換
  reason      text          -- 'correct_answer' | 'streak_bonus' | 'mission_complete' | 'redemption' | 'parent_adjust'
  ref_id      uuid NULL     -- 関連レコードID (answer_record_id等)
  created_at  timestamptz
-- 現在残高は SUM(delta) のビューで算出

-- 親管理の報酬カタログ
reward_catalog
  id          uuid PK
  name        text
  description text
  point_cost  int
  active      bool DEFAULT true
  created_at  timestamptz

-- 報酬交換申請
redemption_requests
  id                   uuid PK
  reward_id            FK
  point_cost_snapshot  int           -- 申請時のコストを保持
  status               text          -- 'pending' | 'approved' | 'rejected'
  requested_at         timestamptz
  resolved_at          timestamptz NULL
  parent_note          text NULL
```

### 3.3 RLS（Row Level Security）設計

- **子セッション（PIN認証、Cookie）**:
  - 読み取り: `questions`, `topics`, `subjects`, `reward_catalog`, 自分の進捗系テーブル
  - 書込: `answer_records` の INSERT のみ
  - **禁止**: `points_ledger` への直接書込、`redemption_requests.status` の直接更新
- **親（Supabase Auth）**:
  - 全テーブル読み書き可（承認、カタログ管理、問題登録）
- **Server Actions経由のみ**:
  - ポイント付与（`points_ledger` INSERT）
  - 報酬承認・却下
  - FSRSカード更新
  - Service Role Keyで実行、ビジネスロジックで不正防止

### 3.4 重要な設計判断

1. **ポイントは台帳方式**: 残高フィールドを持たず、`SUM(delta)` で算出。履歴トレーサビリティと改ざん検知が容易。
2. **コストのスナップショット**: `redemption_requests.point_cost_snapshot` に申請時の値を保持。親が後でカタログを変えても過去申請に影響しない。
3. **ソフトデリート**: `questions.active = false` で無効化し、既存 `answer_records` との整合性を保つ。
4. **FSRS状態を別テーブル**: 問題定義（`questions`）と学習状態（`srs_cards`）を分離。コンテンツ差し替えと学習ログが独立。

---

## 4. データフロー・学習ループ

### 4.1 デイリー学習セッション

```
[子がiPadで / にアクセス]
        │
        ▼
[PIN入力] ──(Cookieセッション発行)──▶
        │
        ▼
┌──────────────────────────────┐
│ ホーム画面                   │
│  ├─ 今日のミッション進捗     │
│  ├─ ストリーク日数           │
│  ├─ 現在ポイント             │
│  └─ [スタート] ボタン         │
└──────────┬───────────────────┘
           ▼
  [今日のキュー構築（Server）]
  ├─ SRS due カード（due_at ≤ now）を優先
  ├─ 新規問題を混ぜる（上限あり）
  └─ target_count に達するまで
           ▼
┌──────────────────────────────┐
│ 問題画面（1問ずつ）          │
│  問題文 + 4択ボタン          │
└──────────┬───────────────────┘
           ▼
  [回答をServer Actionで送信]
           │
           ▼
  ┌──────────────────────────────────┐
  │ サーバー側処理（1トランザクション）│
  │ 1. 正誤判定                       │
  │ 2. answer_records INSERT          │
  │ 3. FSRS更新（srs_cards UPDATE）   │
  │ 4. ポイント計算 & 台帳INSERT       │
  │ 5. daily_missions.completed++     │
  │ 6. ミッション完遂ならストリーク更新│
  └──────────────────────────────────┘
           ▼
  [結果フィードバック (◯/✕ + 解説 + 獲得pt)]
           │
           ▼
  [次の問題 または 完了画面]
           │
           ▼
  [完了: ストリーク更新・ボーナスpt表示]
```

### 4.2 「今日のキュー」構築ロジック

```
target_count = 20   # デフォルト、親が変更可能

1. due_at ≤ now の SRSカードを due_at 昇順で取得
   → 上限 target_count の 70%（=14問）
2. 新規（未学習）問題を最近の苦手トピック傾斜で取得
   → 残り 30%（=6問）
3. 足りなければ due_at 近傍（明日予定）から前倒し
4. シャッフルして順序をランダム化
```

### 4.3 ポイント計算ルール

```
1問正解時の獲得pt:
  base_pt           = 1
  difficulty_weight = question.difficulty        # 1〜5
  streak_bonus      = min(1 + streak_days / 30, 2.0)   # 30日で2倍上限
  pt = round(base_pt × difficulty_weight × streak_bonus)

ミッション完遂ボーナス: +10pt
週次皆勤ボーナス     : +50pt（7日連続達成時）

誤答時: 0pt（マイナスにはしない、心理的負担回避）
```

### 4.4 SRS評価マッピング

FSRS は Again/Hard/Good/Easy の4段階。MCQ特性に合わせ以下でマッピング:

| 結果 | 反応時間 | FSRS評価 |
|---|---|---|
| 誤答 | - | Again (1) |
| 正答 | > 15秒 | Hard (2) |
| 正答 | 5-15秒 | Good (3) |
| 正答 | < 5秒 | Easy (4) |

反応速度を組み合わせることで、「まぐれ正解」を間隔短縮に反映しやすくなる。

### 4.5 報酬交換フロー

```
[子: カタログ画面で報酬をタップ]
        │
        ▼
[交換申請をServer Actionで送信]
  ├─ 現在残高 >= point_cost ? を検証
  ├─ redemption_requests INSERT（status=pending、ポイント未消費）
  └─ 親に通知（MVPではアプリ内バッジのみ）
        │
        ▼
[親: 管理画面で pending 一覧確認]
        │
        ▼
[承認 or 却下]
  ├─ 承認: points_ledger に -cost INSERT、status=approved
  └─ 却下: status=rejected、ポイント変化なし
```

**重要**: ポイントは**承認時に消費**。申請だけでは残高マイナスにならない → 親が柔軟に対応可能。

### 4.6 親ダッシュボード（デフォルトビュー）

優先度 ③→①→⑦ に対応:

1. **苦手分野** — 過去30日の `answer_records` から、トピック別正答率ワースト5
2. **学習量** — 日次の `answered_count`, `correct_count` の折れ線（過去30日）
3. **コンテンツ在庫** — 科目×トピック別の `active=true` 問題数ヒートマップ

### 4.7 エッジケース

| ケース | 挙動 |
|---|---|
| 今日すでに完了後さらに学習 | 追加学習として受付、SRSは進む、ストリークは1日1回だけ更新 |
| 1日サボった | `freeze_tokens > 0` なら自動消費でストリーク継続（残量は通知）。0なら翌日0リセット |
| 親が特別に補填したい（病気・旅行等） | 親ダッシュボードに「ストリーク補填」ボタン（月1回制限、freeze_tokensとは独立） |
| 問題在庫ゼロの科目がある | キュー構築時にスキップ、親ダッシュボードに警告表示 |
| 日付またぎ（深夜に学習継続） | タイムゾーン `Asia/Tokyo` 固定、0時で日付境界 |
| PIN連続失敗 | 5回失敗で10分ロック（家庭用、厳格ではない） |

---

## 5. エラーハンドリング・非機能要件

### 5.1 エラーハンドリング方針

| レイヤー | 責務 |
|---|---|
| UI (Client) | ネットワーク失敗時のリトライUI・ユーザーフレンドリーなメッセージ表示 |
| Server Actions | Zodバリデーション・ビジネスルール違反の明示的エラー・トランザクション境界 |
| DB (Supabase) | RLS違反・制約違反は例外として伝播、Server Actionで捕捉 |

| シナリオ | 表示/挙動 |
|---|---|
| 回答送信時にネット切断 | クライアントでローカル再送キュー（最大3回、指数バックオフ）。失敗時は「接続を確認して再試行」バナー |
| PIN入力が不正 | 「PINが違うよ」表示、試行カウンタ+1 |
| 承認済み報酬を再承認 | 409エラー、UI側で「処理済み」表示に切替 |
| 残高不足で交換申請 | Server Actionで弾き、「ポイントが足りないよ（あとXptでした）」 |
| 今日のキューが0件 | 「今日の分は終わったよ！」画面、任意学習ボタン |
| SRS更新中にFSRS例外 | `answer_records` は記録される、SRS更新は失敗ログ、次回バッチで回復 |

### 5.2 セキュリティ非機能要件

- **環境変数**: Supabase URL / anon key / service role key は Vercel 環境変数管理。service role key は Server Actions のみで使用。
- **CSRF**: Next.js Server Actions は同一オリジン前提、外部トリガー不可。
- **PIN総当たり対策**: IPまたはセッション単位で10分間5回制限。
- **ポイント整合性**: `points_ledger` への書込はServer Actionsのみ。子セッションからの直接書込はRLSで禁止。
- **報酬承認の冪等性**: `redemption_requests.status` が `pending` 以外なら承認操作は no-op。

### 5.3 パフォーマンス目標

| 指標 | 目標 |
|---|---|
| 回答送信→次問題表示 | < 500ms (p95) |
| ホーム画面初回表示 | < 1.5s (LCP) |
| 親ダッシュボード表示 | < 2s（集計クエリあり） |
| 同時想定ユーザー数 | 1（家族専用） |

→ 低負荷前提なので **Supabase Free tier で十分**。

### 5.4 アクセシビリティ / UX

- iPadタップターゲット **最小 44×44pt**（Apple HIG準拠）
- 4択ボタンは画面下半分の大きなタイルで配置（親指リーチ）
- 正誤フィードバック: 視覚（色）+ 音声（ミュート可）
- フォントサイズ切替（中・大・特大）
- ダークモード対応
- iPadの**画面回転両対応**（縦=1問集中、横=選択肢広く）

### 5.5 国際化・タイムゾーン

- 日本語のみ（i18n不要）
- タイムゾーンは `Asia/Tokyo` 固定、DBは `timestamptz` でUTC保存、表示時にJST変換

### 5.6 データバックアップ・保守

- Supabase自動バックアップ
- 親ダッシュボードに「全データCSVエクスポート」ボタン
- 9年間の長期利用を想定し、月次でDBダンプをスクリプト化（cron/GitHub Actions）

### 5.7 PWA対応

- `manifest.webmanifest` で名前・アイコン・テーマ色設定
- iPad Safari「ホーム画面に追加」で起動可能
- Service Workerは最小限（キャッシュ戦略は `stale-while-revalidate`）

### 5.8 ランニングコスト見積もり

| 項目 | コスト |
|---|---|
| Vercel Hobby | 無料 |
| Supabase Free | 無料（DB 500MB、月5万リクエスト）→ 1人利用なら余裕 |
| ドメイン | 任意 |
| **合計** | **0円〜1500円/年** |

---

## 6. テスト戦略

| レイヤー | ツール | カバレッジ目標 | 重点 |
|---|---|---|---|
| ユニット | Vitest | 80%+ | SRS計算、ポイント計算、キュー構築 |
| 統合 | Vitest + Supabase local | 主要Server Actions | RLS、トランザクション境界 |
| E2E | Playwright | 重要フロー4つ | ログイン→回答→報酬交換→親承認 |

### 必ずユニットテストを書く純粋関数

```ts
// src/lib/srs/rating.ts
export function mapAnswerToFsrsRating(isCorrect: boolean, responseMs: number): 1|2|3|4

// src/lib/points/calculate.ts
export function calculatePoints(difficulty: number, streakDays: number): number

// src/lib/daily/buildQueue.ts
export function buildDailyQueue(dueCards: Card[], newQuestions: Question[], target: number): Question[]
```

### E2Eカバーする重要フロー

1. 子: PIN → 今日のミッション→20問回答→完了画面・pt獲得確認
2. 親: ログイン→問題を1件登録→子側で出題されるか
3. 子: 報酬交換申請 → 親: 承認 → 子: 残高が減っている
4. ストリーク: 2日連続完了→ボーナス反映

---

## 7. ディレクトリ構成

```
rangaku/
├─ app/
│  ├─ (child)/                    # 子供用ルート（PIN認証）
│  │  ├─ page.tsx                 # ホーム
│  │  ├─ play/page.tsx            # 問題画面
│  │  ├─ rewards/page.tsx         # 報酬カタログ
│  │  └─ layout.tsx               # PIN gate
│  ├─ admin/                      # 親用（Supabase Auth）
│  │  ├─ page.tsx                 # ダッシュボード
│  │  ├─ questions/page.tsx       # 問題管理
│  │  ├─ rewards/page.tsx         # カタログ管理
│  │  └─ redemptions/page.tsx     # 承認ページ
│  ├─ api/
│  └─ actions/                    # Server Actions
├─ src/
│  ├─ lib/
│  │  ├─ srs/                     # FSRS wrapper
│  │  ├─ points/                  # 計算ロジック
│  │  ├─ daily/                   # キュー構築
│  │  └─ supabase/                # client/server helpers
│  ├─ components/
│  │  ├─ ui/                      # shadcn/ui
│  │  ├─ child/                   # 子UI部品
│  │  └─ admin/                   # 親UI部品
│  └─ types/
├─ supabase/
│  ├─ migrations/                 # SQLマイグレーション
│  └─ seed.sql                    # 初期データ（5科目等）
├─ tests/
│  ├─ unit/
│  └─ e2e/
└─ docs/superpowers/specs/
```

---

## 8. MVP実装スコープ

### ✅ やる（MVP）

- 5科目・トピック階層のシード
- 4択問題CRUD（親管理画面、CSV/JSONバルクインポート）
- 子PIN認証 + 親Supabase Auth
- デイリーミッション（target_count設定可能）
- FSRSによるSRSキュー構築
- 回答→ポイント付与→台帳記録
- ストリーク管理 + streak_freeze（月1回使用可）
- 報酬カタログCRUD（親）
- 交換申請 → 承認フロー
- 親ダッシュボード（苦手・学習量・在庫 の3ビュー）
- PWA対応（ホーム画面追加）
- ダークモード + フォントサイズ切替
- データCSVエクスポート

### ❌ やらない（将来拡張）

- アバター・ペット育成などのバーチャル要素
- バッジ・実績解除システム
- 音声問題・画像問題・手書き入力
- 4択以外の問題形式
- 親への通知メール・LINE連携
- 複数子供対応
- オフライン対応
- ネイティブアプリ化
- ソーシャル機能（友達・ランキング）

---

## 9. 実装フェーズ

| Phase | 内容 | 目安 |
|---|---|---|
| 1 | 基盤: Next.js + Supabase セットアップ、schemaマイグレーション、認証 | 3日 |
| 2 | コア学習ループ: 問題CRUD + 回答 + ポイント台帳 | 4日 |
| 3 | SRS: FSRS統合、デイリーキュー構築 | 3日 |
| 4 | 報酬: カタログ + 申請/承認フロー | 2日 |
| 5 | 親ダッシュボード: 3ビュー + CSV出力 | 3日 |
| 6 | PWA・UX仕上げ・テスト拡充 | 3日 |
| **合計** | | **約18日** |

### 最初のマイルストーン

**「子供が1問回答して1pt獲得できる」** を最速ゴールに設定。Phase 1+2の最小部分で到達可能。ここまで動けば、後の機能追加は既存スキーマ上に積み重ねるだけ。

---

## 10. 参考文献

- [Duolingo: How Duolingo's Streak Builds Habit](https://blog.duolingo.com/how-duolingo-streak-builds-habit/) — 習慣形成と損失回避バイアス
- [Khan Academy: Introducing Streaks and Levels](https://support.khanacademy.org/hc/en-us/articles/28946883989261) — 学習科学に基づくストリーク設計
- [Octalysis Framework](https://yukaichou.com/gamification-examples/10-best-gamification-education-apps/) — ゲーミフィケーション設計原理
- [Open Spaced Repetition (FSRS)](https://github.com/open-spaced-repetition) — 採用予定SRSアルゴリズム
- [Supabase Next.js App Router Template](https://vercel.com/templates/next.js/supabase) — 認証セットアップの参考
