# Phase 4: 報酬カタログ + 交換申請 + 親承認 設計書

**作成日**: 2026-04-18
**ステータス**: 設計承認済み、実装計画待ち
**親設計書**: `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`（§4.5 を具体化）
**前提**: Phase 1+2+3 完了

---

## 1. スコープ

本 Phase で実装するもの:

- 親による報酬カタログの CRUD（追加・編集・有効/無効切替、論理削除のみ）
- 子による交換申請（`pending` で記録、ポイント未消費）
- 子による申請キャンセル（pending中のみ、物理削除）
- 親による承認・却下（承認時に `points_ledger` へ -cost、残高不足時は承認不可）
- 親ダッシュボードに pending 件数カード追加、admin ナビに「ごほうび」「申請」追加
- 子 `/rewards` にカタログ + 申請中 + 履歴を一画面表示

本 Phase で実装しないもの:

- 親ダッシュボードの統計可視化（Phase 5）
- 親への Push/Email 通知（将来拡張）
- 申請取り消し機能（却下後の再申請はできる）
- 報酬在庫数管理（例: 「ゲーム30分、週1回まで」）

---

## 2. 前提となる決定事項

ブレスト結果:

| トピック | 決定 | 備考 |
|---|---|---|
| 親の CRUD スコープ | **追加・編集・active toggle**（ハード削除なし） | 過去の `redemption_requests` を守るため。snapshot で履歴整合性は維持される。 |
| pending 中の残高表示（子） | **現在残高のみ**（仮予約控除なし） | 親が承認時にチェック、UI複雑化を避ける。 |
| 複数申請の上限 | **何件でも pending 可** | 承認時に残高不足ならエラー。 |
| 子側ページ構成 | **単一ページ（タブなし）** | `/rewards` にカタログ・申請中・履歴を順に表示。 |
| 親側承認UIの場所 | `/admin/redemptions`（pending/all 切替） + ダッシュボードカード + ナビバッジ | 両方で気づける。 |
| 承認・却下・キャンセルの冪等性 | **楽観ロック（`WHERE status='pending'`）** | 競合時は後者が no-op + エラー。 |
| 子申請キャンセル | **pending の物理削除** | 履歴を汚さない。 |
| 却下理由 | `redemption_requests.parent_note` に格納（任意） | 子画面で表示。 |

---

## 3. データモデル

**スキーマ変更なし**。Phase 1 の以下テーブルをそのまま使用:

```sql
reward_catalog (
  id uuid PK,
  name text NOT NULL,
  description text,
  point_cost int NOT NULL CHECK (point_cost > 0),
  active bool NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
)

redemption_requests (
  id uuid PK,
  reward_id uuid NOT NULL REFERENCES reward_catalog(id) ON DELETE RESTRICT,
  point_cost_snapshot int NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  parent_note text
)
```

**`points_ledger.reason` の新規値:** `'redemption'`（承認時に `delta = -snapshot_cost` で INSERT、`ref_id = redemption_requests.id`）。

**点数収支:**
- `points_balance` ビューは既存の `SUM(delta)` なので自動で反映
- 承認時のみ残高減少、申請・却下・キャンセルは残高変化なし

---

## 4. モジュール分割

```
src/lib/rewards/
├─ status.ts                 # ReqStatus型 + ラベルマッピング（純粋）
└─ balance.ts                # 現在残高取得（DBラップ）

app/
├─ (child)/rewards/
│  ├─ page.tsx               # Server Component: カタログ + 申請中 + 履歴
│  └─ rewards-client.tsx     # Client Component: 申請確認ダイアログ / キャンセル
├─ admin/(protected)/
│  ├─ rewards/
│  │  ├─ page.tsx            # 一覧 + active toggle
│  │  ├─ new/page.tsx        # 追加フォーム
│  │  └─ [id]/edit/page.tsx  # 編集フォーム
│  └─ redemptions/
│     └─ page.tsx            # pending + history 切替
└─ actions/
   ├─ rewards.ts             # createReward / updateReward / setRewardActive
   └─ redemptions.ts         # requestRedemption / cancelRedemption
                             # approveRedemption / rejectRedemption
```

**責務:**
- `src/lib/rewards/status.ts`: 純粋関数。`'pending'|'approved'|'rejected'` のラベル（`'申請中'|'もらったよ'|'もらえなかった'`）、色クラス等。
- `src/lib/rewards/balance.ts`: `getCurrentBalance(supabase)` のヘルパー。`points_balance` view をラップ。
- Server Actions はすべて Service Role 経由の書込、子/親セッションを冒頭でチェック。

---

## 5. コア関数シグネチャ

### 5.1 `src/lib/rewards/status.ts`

```ts
export type ReqStatus = 'pending' | 'approved' | 'rejected';

export const STATUS_LABELS: Record<ReqStatus, string> = {
  pending: '申請中',
  approved: 'もらったよ',
  rejected: 'もらえなかった',
};

export const STATUS_VARIANTS: Record<ReqStatus, { badge: string; card: string }> = {
  pending: { badge: 'bg-orange-100 text-orange-700', card: 'border-orange-300 bg-orange-50' },
  approved: { badge: 'bg-green-100 text-green-700', card: 'border-green-300 bg-green-50' },
  rejected: { badge: 'bg-slate-100 text-slate-600', card: 'border-slate-300 bg-slate-50' },
};
```

### 5.2 `src/lib/rewards/balance.ts`

```ts
export async function getCurrentBalance(
  supabase: SupabaseClient<Database>,
): Promise<number>;
```

### 5.3 Server Actions

```ts
// app/actions/rewards.ts (親認証必須)
export async function createReward(formData: FormData): Promise<void>;  // redirect
export async function updateReward(id: string, formData: FormData): Promise<void>;
export async function setRewardActive(id: string, active: boolean): Promise<void>;

// app/actions/redemptions.ts
// 子認証必須
export async function requestRedemption(rewardId: string): Promise<void>;
export async function cancelRedemption(requestId: string): Promise<void>;

// 親認証必須
export async function approveRedemption(requestId: string): Promise<void>;
export async function rejectRedemption(requestId: string, note: string): Promise<void>;
```

---

## 6. データフロー

### 6.1 子: 申請 (`requestRedemption`)

```
1. getChildSession() で認証
2. Zod: { reward_id: uuid }
3. service client で reward_catalog WHERE id=? AND active=true → 取得
   見つからなければ throw 'REWARD_NOT_FOUND'
4. redemption_requests INSERT {
     reward_id,
     point_cost_snapshot: reward.point_cost,
     status: 'pending'
   }
5. revalidatePath('/rewards')
```

### 6.2 子: キャンセル (`cancelRedemption`)

```
1. 子セッション確認
2. Zod: { id: uuid }
3. DELETE FROM redemption_requests WHERE id=? AND status='pending'
4. affected rows == 0 → throw 'ALREADY_RESOLVED'
5. revalidatePath('/rewards')
```

### 6.3 親: 承認 (`approveRedemption`)

```
1. 親認証（Supabase Auth、createServerSupabaseClient）
2. Zod: { id: uuid }
3. 申請取得（id, snapshot_cost, status='pending'）
   pending 以外 → throw 'ALREADY_RESOLVED'
4. getCurrentBalance(supabase) で現残高
5. balance < snapshot_cost → throw 'INSUFFICIENT_BALANCE'
6. UPDATE redemption_requests
     SET status='approved', resolved_at=now()
     WHERE id=? AND status='pending'
   affected rows == 0 → throw 'ALREADY_RESOLVED'
7. INSERT points_ledger {
     delta: -snapshot_cost,
     reason: 'redemption',
     ref_id: request.id
   }
8. revalidatePath('/admin/redemptions', '/admin', '/', '/rewards')
```

### 6.4 親: 却下 (`rejectRedemption`)

```
1. 親認証
2. Zod: { id: uuid, note?: string (max 500) }
3. UPDATE redemption_requests
     SET status='rejected', resolved_at=now(), parent_note=note
     WHERE id=? AND status='pending'
   affected rows == 0 → throw 'ALREADY_RESOLVED'
4. ポイント変化なし
5. revalidatePath('/admin/redemptions', '/rewards')
```

### 6.5 子: `/rewards` 表示

```
Server Component:
1. 子セッション確認
2. Promise.all:
   - reward_catalog WHERE active=true ORDER BY point_cost
   - redemption_requests
       LEFT JOIN reward_catalog ON reward_id
       ORDER BY COALESCE(resolved_at, requested_at) DESC
       LIMIT 30
   - balance from points_balance
3. 履歴をステータスごとに分類して表示
```

### 6.6 親: `/admin/redemptions` 表示

```
Server Component:
1. 親認証
2. searchParams.status ('pending' | 'all'、デフォルト 'pending')
3. redemption_requests + reward_catalog LEFT JOIN
   status='pending' フィルタ or 全件
4. getCurrentBalance で残高
5. 各pendingに承認/却下UI、残高不足なら承認ボタン disabled
```

### 6.7 親: カタログ CRUD

- `createReward`: Zod で validate、`reward_catalog` INSERT、`/admin/rewards` redirect
- `updateReward`: `where id=?` で UPDATE、`/admin/rewards` redirect
- `setRewardActive(id, boolean)`: `active` のみトグル

---

## 7. UI構成

### 7.1 `/` ホーム（子）

既存のCTAボタンの下に、副次 CTA:

```
[学習をはじめる] (既存、大きいボタン)
[ごほうびをみる]  (追加、中サイズ、/rewards へ)
```

### 7.2 `/rewards`（子）単一ページ

```
[上部: ポイント残高表示 "100 pt"]

━━ もらえるごほうび ━━━━━━━━━━━━━━
  Grid 2-column (md:)
  ┌─────────────┐  ┌─────────────┐
  │ アイス       │  │ ゲーム30分   │
  │ 10 pt       │  │ 50 pt       │
  │ [もらう]    │  │ [もらう]    │
  └─────────────┘  └─────────────┘

━━ 申請中 ━━━━━━━━━━━━━━━━━━━━━━
  ⏳ アイス 10pt  [キャンセル]

━━ これまで ━━━━━━━━━━━━━━━━━━━━
  ✓ ゲーム30分 50pt (承認 4/15)
  ✕ おかし 20pt (却下: "ごはん食べてから")
```

**挙動:**
- 「もらう」ボタン → 確認ダイアログ「10ptでアイスをもうしこむ？」→ [もうしこむ][やめる]
- もうしこむ → Server Action → 成功で自動リロード、「申請中」セクションに追加
- 「キャンセル」ボタン → Server Action 即実行、カードが消える
- 空の「もらえるごほうび」の場合: 「まだごほうびがないよ、おうちのひとに作ってもらおう」

### 7.3 `/admin` ダッシュボード拡張

既存のカード群に追加:

```
┌─ 申請待ち ─────┐
│  N件           │   ← N>0 なら bg-red-50、クリックで /admin/redemptions
└────────────────┘
```

### 7.4 `admin/(protected)/layout.tsx` ナビ拡張

```
[問題登録] [ごほうび] [申請 (N)]
```

- `/admin/rewards` と `/admin/redemptions` へのリンク
- pending 件数バッジは layout 内で count 取得

### 7.5 `/admin/rewards`（親）

```
[ダッシュボードへ戻る]  [+ ごほうびを追加]

テーブル:
| 名前         | コスト | 状態    | 操作                   |
|--------------|--------|---------|------------------------|
| アイス       | 10pt   | 有効    | [編集] [無効化]        |
| おもちゃ     | 100pt  | 無効    | [編集] [有効化]        |
```

active toggle は inline Server Action ボタン、編集は別ページへ遷移。

### 7.6 `/admin/rewards/new` と `/admin/rewards/[id]/edit`

フォーム:
- 名前 (text, required, 1-100文字)
- 説明 (textarea, optional, max 500)
- コスト (number, 1以上の整数)
- [保存] → `/admin/rewards` へリダイレクト

### 7.7 `/admin/redemptions`（親）

```
フィルタ: [申請中(N)] [すべて]

現残高: 120 pt

申請カード:
┌─────────────────────────────────┐
│ アイス  10pt           申請中   │
│ 2026-04-18 18:30                │
│                                 │
│ [承認 (110pt → 100pt)] [却下]   │
└─────────────────────────────────┘

┌─────────────────────────────────┐
│ ゲーム1h  100pt       残高不足! │
│ 2026-04-18 17:00                │
│ 必要 100pt、現 80pt             │
│ [承認(不可)] [却下]             │
└─────────────────────────────────┘

履歴（status='all' 時のみ）:
✓ アイス 10pt (承認 4/15)
✕ おかし 20pt (却下: "ごはん食べてから")
```

**挙動:**
- 「承認」クリック → Server Action → 成功でリロード、カードは履歴セクションへ
- 「却下」クリック → note 入力モーダル → Server Action → リロード
- 残高不足カードの承認ボタンは `disabled` + 赤字メッセージ

---

## 8. エラーハンドリング

| シナリオ | 挙動 |
|---|---|
| 子が削除済 reward を申請 | Server Action で `REWARD_NOT_FOUND`、子画面に `alert` |
| 親が承認時に残高不足 | Server Action で `INSUFFICIENT_BALANCE`、UI側で事前 disabled |
| 子がキャンセルしようとしたが既に承認済 | `ALREADY_RESOLVED`、子画面に `alert`、ページリロードで最新状態へ |
| 親が同じ申請を連打 | 2回目以降の UPDATE は affected=0、`ALREADY_RESOLVED` でno-op |
| 親が active=false の reward を編集しようとする | 可能（論理削除の戻し目的もあるため）。active=false でも編集は許可、削除は不可 |
| 親がカタログから name や cost を変更した後、過去の pending 申請が存在する | snapshot を信頼、承認時は snapshot_cost で計算。子側履歴・親側履歴ともに snapshot_cost を表示 |

---

## 9. テスト戦略

### 9.1 ユニットテスト

| ファイル | ケース数 | 観点 |
|---|---|---|
| `tests/unit/rewards-status.test.ts` | 3 | 3 status に対するラベル取得、CSS クラスが定義済み |

純粋関数層は薄い（型 + ラベル）ため、カバレッジは Server Action の E2E に委ねる。

### 9.2 E2Eテスト（Playwright）

`tests/e2e/redemption.spec.ts`（新規）:

1. fixture: `reward_catalog` に `テスト報酬 10pt` 作成、`points_ledger` に事前 +20pt
2. 子PINログイン → `/rewards`
3. 「テスト報酬」カードの「もらう」クリック → ダイアログ → 「もうしこむ」
4. 「申請中」セクションに表示確認
5. 親 authenticated fixture で `/admin/redemptions` → pending が1件
6. 「承認」クリック
7. 子コンテキストに戻り `/rewards` リロード → 履歴に approved 表示、残高 10pt

`tests/e2e/redemption-reject.spec.ts`:

1. 申請送信
2. 親 `/admin/redemptions` → 「却下」+ note 入力
3. 子画面に rejected + note 表示

`tests/e2e/redemption-cancel.spec.ts`:

1. 申請送信
2. 子が「キャンセル」
3. 申請カードが消える、pending が履歴にも残らない

`tests/e2e/admin-rewards.spec.ts`:

1. 親 `/admin/rewards/new` でフォーム入力 → 作成
2. 一覧に表示確認
3. 編集ページで name 変更 → 保存 → 一覧に反映
4. 「無効化」クリック → status が `無効` になる、子側 `/rewards` で消える

### 9.3 Fixture 拡張

`tests/e2e/fixtures/setup.ts`:

- `resetForE2E()` に `redemption_requests`、`reward_catalog` の削除を追加
- 「テスト報酬」等を `E2E-reward:%` プレフィクスで扱い、他テストと干渉しない形で cleanup

### 9.4 既存テストの影響

- `first-milestone.spec.ts` / `daily-mission.spec.ts`: 直接の影響なし（ホームに「ごほうびをみる」ボタン追加するが、`学習をはじめる` リンクの locator は変えない）
- `parent-login.spec.ts`: 管理画面のナビに「ごほうび」「申請」が追加される → 既存アサーションに影響しないことを確認

### 9.5 統合テスト

Phase 3 同様、Next.js Server Action を vitest から呼ぶのはセットアップコスト高のため、本 Phase も E2E カバレッジで担保。

---

## 10. 完了条件

- `/admin/rewards/new` で報酬を登録できる
- `/admin/rewards` で編集・有効化/無効化ができる
- 子 `/rewards` でカタログから申請できる
- pending 申請は「申請中」セクションに表示され、キャンセルできる
- 親 `/admin/redemptions` で承認・却下ができる
- 承認時にポイントが減少、却下/キャンセル時は変化なし
- 残高不足時は承認ボタン disabled
- 子画面で approved/rejected の履歴が `parent_note` 付きで表示される
- ユニット 3 + 既存全 pass、新規E2E 4本 pass、typecheck/lint clean

## 11. 次のプランで扱う内容

Phase 5: 親ダッシュボードの可視化（苦手分野 / 学習量 / 在庫）+ CSV/JSONバルクインポート + CSVエクスポート
