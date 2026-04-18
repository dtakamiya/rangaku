# Phase 4: 報酬カタログ + 交換申請 + 親承認 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 親が報酬を登録、子が申請、親が承認・却下する完全なフロー（ポイント消費は承認時のみ）を動かす。

**Architecture:** 既存 Next.js App Router + Supabase (Service Role Server Actions) の上に、`src/lib/rewards/` 純粋関数層と `app/actions/{rewards,redemptions}.ts` を追加。UI: `/rewards`（子）、`/admin/rewards`（親カタログ）、`/admin/redemptions`（親承認）。

**Tech Stack:** Next.js 15, TypeScript strict, Supabase, Zod, Vitest, Playwright。

**Spec:** `docs/superpowers/specs/2026-04-18-phase4-rewards-redemption-design.md`

**Prerequisite:** Phase 1+2+3 完了。

---

## File Structure

### 新規作成

```
src/lib/rewards/
├─ status.ts                      # 純粋: ReqStatus型 + ラベル/色
└─ balance.ts                     # DB: 現在残高取得

app/
├─ (child)/rewards/
│  ├─ page.tsx                    # Server Component
│  └─ rewards-client.tsx          # Client: 申請確認ダイアログ / キャンセル
├─ admin/(protected)/
│  ├─ rewards/
│  │  ├─ page.tsx                 # 一覧 + active toggle
│  │  ├─ new/page.tsx             # 追加フォーム
│  │  ├─ [id]/edit/page.tsx       # 編集フォーム
│  │  └─ active-toggle.tsx        # Client Component: toggle button
│  └─ redemptions/
│     ├─ page.tsx                 # pending + all 切替
│     └─ reject-button.tsx        # Client Component: note入力モーダル
└─ actions/
   ├─ rewards.ts                  # create/update/setActive
   └─ redemptions.ts              # request/cancel/approve/reject

tests/
├─ unit/
│  └─ rewards-status.test.ts
└─ e2e/
   ├─ redemption.spec.ts          # 申請→承認フロー
   ├─ redemption-reject.spec.ts   # 却下フロー
   ├─ redemption-cancel.spec.ts   # キャンセルフロー
   └─ admin-rewards.spec.ts       # カタログCRUD
```

### 修正

```
app/(child)/page.tsx                      # 副次CTA「ごほうびをみる」追加
app/admin/(protected)/layout.tsx          # ナビに「ごほうび」「申請」+ バッジ
app/admin/(protected)/page.tsx            # pendingカード追加
tests/e2e/fixtures/setup.ts               # reward/redemption cleanup 追加
```

---

## Task 1: rewards/status.ts 純粋関数（TDD）

**Files:**
- Create: `tests/unit/rewards-status.test.ts`
- Create: `src/lib/rewards/status.ts`

- [ ] **Step 1: 失敗するテストを書く**

`tests/unit/rewards-status.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { STATUS_LABELS, STATUS_VARIANTS, type ReqStatus } from '@/src/lib/rewards/status';

describe('status labels', () => {
  it('3つのstatusに対応するラベルがある', () => {
    expect(STATUS_LABELS.pending).toBe('申請中');
    expect(STATUS_LABELS.approved).toBe('もらったよ');
    expect(STATUS_LABELS.rejected).toBe('もらえなかった');
  });

  it('各statusにbadgeとcardクラスが定義されている', () => {
    const statuses: ReqStatus[] = ['pending', 'approved', 'rejected'];
    for (const s of statuses) {
      expect(STATUS_VARIANTS[s].badge).toBeTruthy();
      expect(STATUS_VARIANTS[s].card).toBeTruthy();
    }
  });

  it('pendingはオレンジ系、approvedは緑系、rejectedはグレー系のトーン', () => {
    expect(STATUS_VARIANTS.pending.badge).toContain('orange');
    expect(STATUS_VARIANTS.approved.badge).toContain('green');
    expect(STATUS_VARIANTS.rejected.badge).toContain('slate');
  });
});
```

- [ ] **Step 2: 失敗確認**

Run: `npm test -- rewards-status`
Expected: FAIL.

- [ ] **Step 3: 実装**

`src/lib/rewards/status.ts`:

```ts
export type ReqStatus = 'pending' | 'approved' | 'rejected';

export const STATUS_LABELS: Record<ReqStatus, string> = {
  pending: '申請中',
  approved: 'もらったよ',
  rejected: 'もらえなかった',
};

export const STATUS_VARIANTS: Record<ReqStatus, { badge: string; card: string }> = {
  pending: {
    badge: 'bg-orange-100 text-orange-700',
    card: 'border-orange-300 bg-orange-50',
  },
  approved: {
    badge: 'bg-green-100 text-green-700',
    card: 'border-green-300 bg-green-50',
  },
  rejected: {
    badge: 'bg-slate-100 text-slate-600',
    card: 'border-slate-300 bg-slate-50',
  },
};
```

- [ ] **Step 4: テスト合格**

Run: `npm test -- rewards-status`
Expected: 3 passed.

- [ ] **Step 5: コミット**

```bash
git add src/lib/rewards/status.ts tests/unit/rewards-status.test.ts
git commit -m "feat(rewards): add pure status label/variants"
```

---

## Task 2: rewards/balance.ts 残高ヘルパー

**Files:**
- Create: `src/lib/rewards/balance.ts`

- [ ] **Step 1: 実装**

`src/lib/rewards/balance.ts`:

```ts
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/src/types/db';

export async function getCurrentBalance(
  supabase: SupabaseClient<Database>,
): Promise<number> {
  const { data, error } = await supabase
    .from('points_balance')
    .select('balance')
    .single();
  if (error) throw error;
  return data?.balance ?? 0;
}
```

- [ ] **Step 2: 型チェック**

Run: `npm run typecheck`
Expected: エラーなし。

- [ ] **Step 3: コミット**

```bash
git add src/lib/rewards/balance.ts
git commit -m "feat(rewards): add current balance helper"
```

---

## Task 3: rewards Server Actions（CRUD）

**Files:**
- Create: `app/actions/rewards.ts`

- [ ] **Step 1: 実装**

`app/actions/rewards.ts`:

```ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient as createServerSupabaseClient } from '@/src/lib/supabase/server';

const RewardSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional().default(''),
  point_cost: z.coerce.number().int().min(1),
});

async function requireParent() {
  const serverSupabase = await createServerSupabaseClient();
  const { data: { user } } = await serverSupabase.auth.getUser();
  if (!user) {
    redirect('/admin/login');
  }
}

export async function createReward(formData: FormData) {
  await requireParent();
  const parsed = RewardSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    point_cost: formData.get('point_cost'),
  });
  if (!parsed.success) {
    throw new Error('入力が不正です: ' + JSON.stringify(parsed.error.flatten()));
  }
  const supabase = createServiceClient();
  const { error } = await supabase.from('reward_catalog').insert({
    name: parsed.data.name,
    description: parsed.data.description || null,
    point_cost: parsed.data.point_cost,
  });
  if (error) throw error;
  revalidatePath('/admin/rewards');
  redirect('/admin/rewards');
}

export async function updateReward(id: string, formData: FormData) {
  await requireParent();
  const parsed = RewardSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    point_cost: formData.get('point_cost'),
  });
  if (!parsed.success) {
    throw new Error('入力が不正です: ' + JSON.stringify(parsed.error.flatten()));
  }
  const supabase = createServiceClient();
  const { error } = await supabase
    .from('reward_catalog')
    .update({
      name: parsed.data.name,
      description: parsed.data.description || null,
      point_cost: parsed.data.point_cost,
    })
    .eq('id', id);
  if (error) throw error;
  revalidatePath('/admin/rewards');
  redirect('/admin/rewards');
}

export async function setRewardActive(id: string, active: boolean) {
  await requireParent();
  const supabase = createServiceClient();
  const { error } = await supabase
    .from('reward_catalog')
    .update({ active })
    .eq('id', id);
  if (error) throw error;
  revalidatePath('/admin/rewards');
  revalidatePath('/rewards');
}
```

- [ ] **Step 2: 型チェック + Lint**

Run: `npm run typecheck && npm run lint`

- [ ] **Step 3: コミット**

```bash
git add app/actions/rewards.ts
git commit -m "feat(rewards): add admin CRUD server actions"
```

---

## Task 4: redemptions Server Actions

**Files:**
- Create: `app/actions/redemptions.ts`

- [ ] **Step 1: 実装**

`app/actions/redemptions.ts`:

```ts
'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient as createServerSupabaseClient } from '@/src/lib/supabase/server';
import { getChildSession } from '@/src/lib/auth/session';
import { getCurrentBalance } from '@/src/lib/rewards/balance';

const UuidSchema = z.string().uuid();
const RejectSchema = z.object({
  id: z.string().uuid(),
  note: z.string().max(500).optional().default(''),
});

async function requireChild(): Promise<void> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');
}

async function requireParent(): Promise<void> {
  const serverSupabase = await createServerSupabaseClient();
  const { data: { user } } = await serverSupabase.auth.getUser();
  if (!user) redirect('/admin/login');
}

export async function requestRedemption(rewardId: string): Promise<void> {
  await requireChild();
  const parsed = UuidSchema.safeParse(rewardId);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { data: reward, error } = await supabase
    .from('reward_catalog')
    .select('id, point_cost, active')
    .eq('id', parsed.data)
    .single();
  if (error || !reward || !reward.active) throw new Error('REWARD_NOT_FOUND');

  const { error: insErr } = await supabase.from('redemption_requests').insert({
    reward_id: reward.id,
    point_cost_snapshot: reward.point_cost,
    status: 'pending',
  });
  if (insErr) throw insErr;

  revalidatePath('/rewards');
}

export async function cancelRedemption(requestId: string): Promise<void> {
  await requireChild();
  const parsed = UuidSchema.safeParse(requestId);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { error, count } = await supabase
    .from('redemption_requests')
    .delete({ count: 'exact' })
    .eq('id', parsed.data)
    .eq('status', 'pending');
  if (error) throw error;
  if (!count) throw new Error('ALREADY_RESOLVED');

  revalidatePath('/rewards');
}

export async function approveRedemption(requestId: string): Promise<void> {
  await requireParent();
  const parsed = UuidSchema.safeParse(requestId);
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { data: req, error: reqErr } = await supabase
    .from('redemption_requests')
    .select('id, point_cost_snapshot, status')
    .eq('id', parsed.data)
    .single();
  if (reqErr || !req) throw new Error('NOT_FOUND');
  if (req.status !== 'pending') throw new Error('ALREADY_RESOLVED');

  const balance = await getCurrentBalance(supabase);
  if (balance < req.point_cost_snapshot) throw new Error('INSUFFICIENT_BALANCE');

  const { error: updErr, count } = await supabase
    .from('redemption_requests')
    .update(
      { status: 'approved', resolved_at: new Date().toISOString() },
      { count: 'exact' },
    )
    .eq('id', req.id)
    .eq('status', 'pending');
  if (updErr) throw updErr;
  if (!count) throw new Error('ALREADY_RESOLVED');

  const { error: ledgerErr } = await supabase.from('points_ledger').insert({
    delta: -req.point_cost_snapshot,
    reason: 'redemption',
    ref_id: req.id,
  });
  if (ledgerErr) throw ledgerErr;

  revalidatePath('/admin/redemptions');
  revalidatePath('/admin');
  revalidatePath('/');
  revalidatePath('/rewards');
}

export async function rejectRedemption(requestId: string, note: string): Promise<void> {
  await requireParent();
  const parsed = RejectSchema.safeParse({ id: requestId, note });
  if (!parsed.success) throw new Error('INVALID_INPUT');

  const supabase = createServiceClient();
  const { error, count } = await supabase
    .from('redemption_requests')
    .update(
      {
        status: 'rejected',
        resolved_at: new Date().toISOString(),
        parent_note: parsed.data.note || null,
      },
      { count: 'exact' },
    )
    .eq('id', parsed.data.id)
    .eq('status', 'pending');
  if (error) throw error;
  if (!count) throw new Error('ALREADY_RESOLVED');

  revalidatePath('/admin/redemptions');
  revalidatePath('/admin');
  revalidatePath('/rewards');
}
```

- [ ] **Step 2: 型チェック + Lint**

Run: `npm run typecheck && npm run lint`
Expected: エラーなし。

- [ ] **Step 3: コミット**

```bash
git add app/actions/redemptions.ts
git commit -m "feat(redemptions): add request/cancel/approve/reject actions"
```

---

## Task 5: 親ナビとダッシュボード更新

**Files:**
- Modify: `app/admin/(protected)/layout.tsx`
- Modify: `app/admin/(protected)/page.tsx`

- [ ] **Step 1: layout.tsx に「ごほうび」「申請」リンク + pending バッジを追加**

`app/admin/(protected)/layout.tsx` 全体を以下に書き換え:

```tsx
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/src/lib/supabase/server';
import { createServiceClient } from '@/src/lib/supabase/service';
import { logoutParent } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login');
  }

  const svc = createServiceClient();
  const { count: pendingCount } = await svc
    .from('redemption_requests')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'pending');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <nav className="flex items-center gap-4">
            <span className="font-semibold text-slate-800">rangaku 管理</span>
            <Link href="/admin" className="text-sm text-slate-600 hover:text-slate-900">
              ダッシュボード
            </Link>
            <Link href="/admin/questions/new" className="text-sm text-slate-600 hover:text-slate-900">
              問題登録
            </Link>
            <Link href="/admin/rewards" className="text-sm text-slate-600 hover:text-slate-900">
              ごほうび
            </Link>
            <Link href="/admin/redemptions" className="text-sm text-slate-600 hover:text-slate-900 flex items-center gap-1">
              申請
              {pendingCount ? (
                <span className="inline-flex items-center justify-center min-w-5 h-5 text-xs bg-red-500 text-white rounded-full px-1">
                  {pendingCount}
                </span>
              ) : null}
            </Link>
          </nav>
          <form action={logoutParent}>
            <Button type="submit" variant="outline" size="sm">
              ログアウト
            </Button>
          </form>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-8">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: ダッシュボードに pending カード追加**

`app/admin/(protected)/page.tsx` 全体を以下に書き換え:

```tsx
import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { todayJst } from '@/src/lib/time/jst';

export default async function AdminDashboardPage() {
  const supabase = createServiceClient();
  const today = todayJst(new Date());

  const [
    { count: questionCount },
    { count: answerCount },
    { data: balance },
    { data: mission },
    { data: streak },
    { count: pendingCount },
  ] = await Promise.all([
    supabase.from('questions').select('*', { count: 'exact', head: true }).eq('active', true),
    supabase.from('answer_records').select('*', { count: 'exact', head: true }),
    supabase.from('points_balance').select('balance').single(),
    supabase
      .from('daily_missions')
      .select('completed_count, target_count, completed_at')
      .eq('date', today)
      .maybeSingle(),
    supabase
      .from('streaks')
      .select('current_days, freeze_tokens')
      .limit(1)
      .single(),
    supabase
      .from('redemption_requests')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending'),
  ]);

  const missionLabel = !mission
    ? '未開始'
    : mission.completed_at
      ? `完遂 ✓ (${mission.completed_count}/${mission.target_count})`
      : `進行中 ${mission.completed_count}/${mission.target_count}`;

  const hasPending = (pendingCount ?? 0) > 0;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">ダッシュボード</h1>
      <ul className="grid gap-4 md:grid-cols-3">
        <Card title="登録問題数" value={String(questionCount ?? 0)} />
        <Card title="総回答数" value={String(answerCount ?? 0)} />
        <Card title="現在のポイント" value={String(balance?.balance ?? 0)} />
        <Card title="今日のミッション" value={missionLabel} />
        <Card
          title="ストリーク"
          value={`🔥 ${streak?.current_days ?? 0}日 / ❄ ${streak?.freeze_tokens ?? 0}個`}
        />
        <Link href="/admin/redemptions">
          <li className={`rounded p-4 shadow cursor-pointer ${hasPending ? 'bg-red-50 border border-red-300' : 'bg-white'}`}>
            <p className="text-sm text-slate-600">申請待ち</p>
            <p className="text-2xl font-bold">{pendingCount ?? 0}件</p>
          </li>
        </Link>
      </ul>
    </div>
  );
}

function Card({ title, value }: { title: string; value: string }) {
  return (
    <li className="bg-white rounded p-4 shadow">
      <p className="text-sm text-slate-600">{title}</p>
      <p className="text-2xl font-bold">{value}</p>
    </li>
  );
}
```

- [ ] **Step 3: 型チェック**

Run: `npm run typecheck`

- [ ] **Step 4: コミット**

```bash
git add "app/admin/(protected)/layout.tsx" "app/admin/(protected)/page.tsx"
git commit -m "feat(admin): add rewards/redemptions nav and pending card"
```

---

## Task 6: /admin/rewards 一覧ページ

**Files:**
- Create: `app/admin/(protected)/rewards/page.tsx`
- Create: `app/admin/(protected)/rewards/active-toggle.tsx`

- [ ] **Step 1: active toggle Client Component**

`app/admin/(protected)/rewards/active-toggle.tsx`:

```tsx
'use client';

import { useTransition } from 'react';
import { setRewardActive } from '@/app/actions/rewards';
import { Button } from '@/components/ui/button';

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant={active ? 'outline' : 'default'}
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          try {
            await setRewardActive(id, !active);
          } catch (e) {
            alert('エラー: ' + (e as Error).message);
          }
        });
      }}
    >
      {active ? '無効化' : '有効化'}
    </Button>
  );
}
```

- [ ] **Step 2: 一覧ページ**

`app/admin/(protected)/rewards/page.tsx`:

```tsx
import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { Button } from '@/components/ui/button';
import { ActiveToggle } from './active-toggle';

export default async function AdminRewardsPage() {
  const supabase = createServiceClient();
  const { data: rewards } = await supabase
    .from('reward_catalog')
    .select('id, name, description, point_cost, active')
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">ごほうびカタログ</h1>
        <Link href="/admin/rewards/new">
          <Button>+ 追加</Button>
        </Link>
      </div>
      <div className="bg-white rounded shadow overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-3">名前</th>
              <th className="p-3">コスト</th>
              <th className="p-3">状態</th>
              <th className="p-3">操作</th>
            </tr>
          </thead>
          <tbody>
            {(rewards ?? []).map(r => (
              <tr key={r.id} className="border-t">
                <td className="p-3">
                  <div className="font-medium">{r.name}</div>
                  {r.description && (
                    <div className="text-xs text-slate-500">{r.description}</div>
                  )}
                </td>
                <td className="p-3">{r.point_cost} pt</td>
                <td className="p-3">{r.active ? '有効' : '無効'}</td>
                <td className="p-3 flex gap-2">
                  <Link href={`/admin/rewards/${r.id}/edit`}>
                    <Button size="sm" variant="outline">編集</Button>
                  </Link>
                  <ActiveToggle id={r.id} active={r.active} />
                </td>
              </tr>
            ))}
            {(!rewards || rewards.length === 0) && (
              <tr><td colSpan={4} className="p-8 text-center text-slate-500">まだ登録がありません</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: 型チェック + 動作確認**

Run: `npm run typecheck`
Expected: エラーなし。

- [ ] **Step 4: コミット**

```bash
git add "app/admin/(protected)/rewards/page.tsx" "app/admin/(protected)/rewards/active-toggle.tsx"
git commit -m "feat(admin): add rewards list page with active toggle"
```

---

## Task 7: /admin/rewards/new 追加フォーム

**Files:**
- Create: `app/admin/(protected)/rewards/new/page.tsx`

- [ ] **Step 1: 実装**

`app/admin/(protected)/rewards/new/page.tsx`:

```tsx
import { createReward } from '@/app/actions/rewards';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';

export default function NewRewardPage() {
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">ごほうびを追加</h1>
      <form action={createReward} className="space-y-4 bg-white p-6 rounded shadow">
        <div className="space-y-2">
          <Label htmlFor="name">名前</Label>
          <Input id="name" name="name" required maxLength={100} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">説明（任意）</Label>
          <textarea
            id="description"
            name="description"
            maxLength={500}
            className="w-full border rounded p-2"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="point_cost">コスト（pt）</Label>
          <Input id="point_cost" name="point_cost" type="number" min={1} required />
        </div>
        <div className="flex gap-2">
          <Button type="submit">作成</Button>
          <Link href="/admin/rewards">
            <Button type="button" variant="outline">キャンセル</Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: 型チェック**

Run: `npm run typecheck`

- [ ] **Step 3: コミット**

```bash
git add "app/admin/(protected)/rewards/new/"
git commit -m "feat(admin): add new reward form"
```

---

## Task 8: /admin/rewards/[id]/edit 編集フォーム

**Files:**
- Create: `app/admin/(protected)/rewards/[id]/edit/page.tsx`

- [ ] **Step 1: 実装**

`app/admin/(protected)/rewards/[id]/edit/page.tsx`:

```tsx
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { updateReward } from '@/app/actions/rewards';
import { createServiceClient } from '@/src/lib/supabase/service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  params: Promise<{ id: string }>;
}

export default async function EditRewardPage({ params }: Props) {
  const { id } = await params;
  const supabase = createServiceClient();
  const { data: reward } = await supabase
    .from('reward_catalog')
    .select('id, name, description, point_cost')
    .eq('id', id)
    .single();
  if (!reward) notFound();

  const boundUpdate = updateReward.bind(null, reward.id);

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">ごほうびを編集</h1>
      <form action={boundUpdate} className="space-y-4 bg-white p-6 rounded shadow">
        <div className="space-y-2">
          <Label htmlFor="name">名前</Label>
          <Input id="name" name="name" required maxLength={100} defaultValue={reward.name} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">説明（任意）</Label>
          <textarea
            id="description"
            name="description"
            maxLength={500}
            className="w-full border rounded p-2"
            defaultValue={reward.description ?? ''}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="point_cost">コスト（pt）</Label>
          <Input
            id="point_cost"
            name="point_cost"
            type="number"
            min={1}
            required
            defaultValue={reward.point_cost}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit">保存</Button>
          <Link href="/admin/rewards">
            <Button type="button" variant="outline">キャンセル</Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: 型チェック**

Run: `npm run typecheck`

- [ ] **Step 3: コミット**

```bash
git add "app/admin/(protected)/rewards/[id]"
git commit -m "feat(admin): add reward edit form"
```

---

## Task 9: /admin/redemptions 承認ページ

**Files:**
- Create: `app/admin/(protected)/redemptions/page.tsx`
- Create: `app/admin/(protected)/redemptions/reject-button.tsx`
- Create: `app/admin/(protected)/redemptions/approve-button.tsx`

- [ ] **Step 1: approve-button.tsx（Client Component）**

`app/admin/(protected)/redemptions/approve-button.tsx`:

```tsx
'use client';

import { useTransition } from 'react';
import { approveRedemption } from '@/app/actions/redemptions';
import { Button } from '@/components/ui/button';

export function ApproveButton({
  id,
  disabled,
}: {
  id: string;
  disabled?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      disabled={disabled || isPending}
      onClick={() => {
        startTransition(async () => {
          try {
            await approveRedemption(id);
          } catch (e) {
            alert('エラー: ' + (e as Error).message);
          }
        });
      }}
    >
      承認
    </Button>
  );
}
```

- [ ] **Step 2: reject-button.tsx**

`app/admin/(protected)/redemptions/reject-button.tsx`:

```tsx
'use client';

import { useState, useTransition } from 'react';
import { rejectRedemption } from '@/app/actions/redemptions';
import { Button } from '@/components/ui/button';

export function RejectButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [isPending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        却下
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <input
        className="border rounded px-2 py-1 text-sm"
        placeholder="理由（任意）"
        value={note}
        maxLength={500}
        onChange={e => setNote(e.target.value)}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={() => {
          startTransition(async () => {
            try {
              await rejectRedemption(id, note);
              setOpen(false);
              setNote('');
            } catch (e) {
              alert('エラー: ' + (e as Error).message);
            }
          });
        }}
      >
        確定
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        やめる
      </Button>
    </div>
  );
}
```

- [ ] **Step 3: 承認ページ本体**

`app/admin/(protected)/redemptions/page.tsx`:

```tsx
import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { STATUS_LABELS, STATUS_VARIANTS, type ReqStatus } from '@/src/lib/rewards/status';
import { ApproveButton } from './approve-button';
import { RejectButton } from './reject-button';

interface Props {
  searchParams: Promise<{ status?: string }>;
}

export default async function AdminRedemptionsPage({ searchParams }: Props) {
  const params = await searchParams;
  const filter = params.status === 'all' ? 'all' : 'pending';

  const supabase = createServiceClient();

  const query = supabase
    .from('redemption_requests')
    .select('id, reward_id, point_cost_snapshot, status, requested_at, resolved_at, parent_note, reward:reward_catalog(name)')
    .order('requested_at', { ascending: false });

  const { data: requests } = filter === 'pending'
    ? await query.eq('status', 'pending')
    : await query;

  const { data: balance } = await supabase
    .from('points_balance')
    .select('balance')
    .single();
  const currentBalance = balance?.balance ?? 0;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">申請一覧</h1>

      <div className="flex items-center gap-4">
        <div className="flex gap-2">
          <Link href="/admin/redemptions?status=pending">
            <span className={`px-3 py-1 rounded text-sm ${filter === 'pending' ? 'bg-slate-800 text-white' : 'bg-white border'}`}>申請中</span>
          </Link>
          <Link href="/admin/redemptions?status=all">
            <span className={`px-3 py-1 rounded text-sm ${filter === 'all' ? 'bg-slate-800 text-white' : 'bg-white border'}`}>すべて</span>
          </Link>
        </div>
        <span className="text-sm text-slate-600">現残高: {currentBalance} pt</span>
      </div>

      <div className="space-y-3">
        {(requests ?? []).map(req => {
          const status = req.status as ReqStatus;
          const variant = STATUS_VARIANTS[status];
          const rewardName = (req.reward as { name: string } | null)?.name ?? '(削除済)';
          const insufficient = currentBalance < req.point_cost_snapshot;

          return (
            <div key={req.id} className={`border rounded p-4 ${variant.card}`}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">
                    {rewardName} <span className="text-sm text-slate-600">{req.point_cost_snapshot} pt</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    申請: {new Date(req.requested_at).toLocaleString('ja-JP')}
                    {req.resolved_at && ` / 確定: ${new Date(req.resolved_at).toLocaleString('ja-JP')}`}
                  </div>
                  {req.parent_note && (
                    <div className="text-sm text-slate-700 mt-1">理由: {req.parent_note}</div>
                  )}
                </div>
                <span className={`text-xs px-2 py-1 rounded ${variant.badge}`}>
                  {STATUS_LABELS[status]}
                </span>
              </div>
              {status === 'pending' && (
                <div className="flex items-center gap-2 mt-3">
                  <ApproveButton id={req.id} disabled={insufficient} />
                  <RejectButton id={req.id} />
                  {insufficient && (
                    <span className="text-xs text-red-600">
                      残高不足（必要 {req.point_cost_snapshot}pt、現 {currentBalance}pt）
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {(!requests || requests.length === 0) && (
          <div className="bg-white rounded p-8 text-center text-slate-500">申請はありません</div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: 型チェック + Lint**

Run: `npm run typecheck && npm run lint`

- [ ] **Step 5: コミット**

```bash
git add "app/admin/(protected)/redemptions/"
git commit -m "feat(admin): add redemptions approval page"
```

---

## Task 10: 子 /rewards ページ（Server Component + Client）

**Files:**
- Create: `app/(child)/rewards/page.tsx`
- Create: `app/(child)/rewards/rewards-client.tsx`

- [ ] **Step 1: rewards-client.tsx**

`app/(child)/rewards/rewards-client.tsx`:

```tsx
'use client';

import { useTransition } from 'react';
import { requestRedemption, cancelRedemption } from '@/app/actions/redemptions';
import { Button } from '@/components/ui/button';

export function RequestButton({ rewardId, name, cost }: { rewardId: string; name: string; cost: number }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      className="w-full"
      disabled={isPending}
      onClick={() => {
        if (!confirm(`${cost}ptで「${name}」をもうしこむ？`)) return;
        startTransition(async () => {
          try {
            await requestRedemption(rewardId);
          } catch (e) {
            alert('エラー: ' + (e as Error).message);
          }
        });
      }}
    >
      もらう
    </Button>
  );
}

export function CancelButton({ requestId }: { requestId: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={() => {
        if (!confirm('申請をキャンセルする？')) return;
        startTransition(async () => {
          try {
            await cancelRedemption(requestId);
          } catch (e) {
            alert('エラー: ' + (e as Error).message);
          }
        });
      }}
    >
      キャンセル
    </Button>
  );
}
```

- [ ] **Step 2: /rewards/page.tsx**

`app/(child)/rewards/page.tsx`:

```tsx
import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { STATUS_LABELS, STATUS_VARIANTS, type ReqStatus } from '@/src/lib/rewards/status';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RequestButton, CancelButton } from './rewards-client';

export default async function RewardsPage() {
  const supabase = createServiceClient();

  const [{ data: catalog }, { data: requests }, { data: balance }] = await Promise.all([
    supabase
      .from('reward_catalog')
      .select('id, name, description, point_cost')
      .eq('active', true)
      .order('point_cost'),
    supabase
      .from('redemption_requests')
      .select('id, status, point_cost_snapshot, requested_at, resolved_at, parent_note, reward:reward_catalog(name)')
      .order('requested_at', { ascending: false })
      .limit(30),
    supabase.from('points_balance').select('balance').single(),
  ]);

  const pending = (requests ?? []).filter(r => r.status === 'pending');
  const history = (requests ?? []).filter(r => r.status !== 'pending');

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/"><Button variant="outline" size="sm">← ホーム</Button></Link>
          <p className="text-2xl font-bold">{balance?.balance ?? 0} pt</p>
        </div>

        <section className="space-y-3">
          <h2 className="text-xl font-bold">もらえるごほうび</h2>
          {(!catalog || catalog.length === 0) && (
            <p className="text-slate-500 text-center py-6">まだごほうびがないよ、おうちのひとに作ってもらおう</p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {(catalog ?? []).map(r => (
              <Card key={r.id}>
                <CardHeader>
                  <CardTitle>{r.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {r.description && <p className="text-sm text-slate-600">{r.description}</p>}
                  <p className="text-2xl font-bold text-center">{r.point_cost} pt</p>
                  <RequestButton rewardId={r.id} name={r.name} cost={r.point_cost} />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {pending.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xl font-bold">申請中</h2>
            {pending.map(r => {
              const variant = STATUS_VARIANTS.pending;
              const name = (r.reward as { name: string } | null)?.name ?? '(削除済)';
              return (
                <div key={r.id} className={`border rounded p-4 flex items-center justify-between ${variant.card}`}>
                  <div>
                    <div className="font-medium">⏳ {name} {r.point_cost_snapshot} pt</div>
                    <div className="text-xs text-slate-500">
                      {new Date(r.requested_at).toLocaleString('ja-JP')}
                    </div>
                  </div>
                  <CancelButton requestId={r.id} />
                </div>
              );
            })}
          </section>
        )}

        {history.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xl font-bold">これまで</h2>
            {history.map(r => {
              const status = r.status as ReqStatus;
              const variant = STATUS_VARIANTS[status];
              const name = (r.reward as { name: string } | null)?.name ?? '(削除済)';
              const mark = status === 'approved' ? '✓' : '✕';
              return (
                <div key={r.id} className={`border rounded p-4 ${variant.card}`}>
                  <div className="flex items-center justify-between">
                    <div className="font-medium">{mark} {name} {r.point_cost_snapshot} pt</div>
                    <span className={`text-xs px-2 py-1 rounded ${variant.badge}`}>
                      {STATUS_LABELS[status]}
                    </span>
                  </div>
                  {r.resolved_at && (
                    <div className="text-xs text-slate-500 mt-1">
                      {new Date(r.resolved_at).toLocaleDateString('ja-JP')}
                    </div>
                  )}
                  {r.parent_note && (
                    <div className="text-sm text-slate-700 mt-2">{r.parent_note}</div>
                  )}
                </div>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
```

- [ ] **Step 3: 型チェック + Lint**

Run: `npm run typecheck && npm run lint`

- [ ] **Step 4: コミット**

```bash
git add "app/(child)/rewards/"
git commit -m "feat(rewards): add child rewards page with catalog and history"
```

---

## Task 11: ホーム画面に「ごほうびをみる」CTA追加

**Files:**
- Modify: `app/(child)/page.tsx`

- [ ] **Step 1: CTAを追加**

`app/(child)/page.tsx` の既存の `<Link href={ctaHref}>...</Link>` ブロックの直後に、もう1つ追加。具体的には既存ファイルの末尾付近:

```tsx
        <Link href={ctaHref}>
          <Button className="w-full h-20 text-2xl">{ctaLabel}</Button>
        </Link>
```

の直下（`</div>` の前）に以下を挿入:

```tsx
        <Link href="/rewards">
          <Button variant="outline" className="w-full h-14 text-lg">
            ごほうびをみる
          </Button>
        </Link>
```

- [ ] **Step 2: 動作確認**

Run: `npm run dev`
→ ログイン後 `/` に「学習をはじめる / つづきをやる」ボタン＋「ごほうびをみる」ボタンが表示される。

- [ ] **Step 3: 型チェック**

Run: `npm run typecheck`

- [ ] **Step 4: コミット**

```bash
git add "app/(child)/page.tsx"
git commit -m "feat(home): add rewards CTA link"
```

---

## Task 12: E2E fixture 拡張

**Files:**
- Modify: `tests/e2e/fixtures/setup.ts`

- [ ] **Step 1: setup.ts の `resetForE2E` 末尾に reward/redemption cleanup + E2E 用報酬を追加**

`tests/e2e/fixtures/setup.ts` の `resetForE2E` 関数に、`questions` 削除の直後に以下を追加:

```ts
  // redemption/reward の cleanup
  await supabase.from('redemption_requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  await supabase.from('reward_catalog').delete().like('name', 'E2E-reward:%');
```

そしてファイル末尾に新しい helper 関数を追加:

```ts
export async function seedE2EReward(name: string, pointCost: number): Promise<string> {
  const supabase = createServiceClient();
  // 既存の同名を削除
  await supabase.from('reward_catalog').delete().eq('name', `E2E-reward:${name}`);
  const { data, error } = await supabase
    .from('reward_catalog')
    .insert({ name: `E2E-reward:${name}`, point_cost: pointCost, active: true })
    .select()
    .single();
  if (error || !data) throw error ?? new Error('reward seed failed');
  return data.id;
}

export async function seedPoints(amount: number, reason = 'parent_adjust'): Promise<void> {
  const supabase = createServiceClient();
  await supabase.from('points_ledger').insert({ delta: amount, reason });
}
```

- [ ] **Step 2: 型チェック**

Run: `npm run typecheck`

- [ ] **Step 3: コミット**

```bash
git add tests/e2e/fixtures/setup.ts
git commit -m "test(e2e): add reward/redemption cleanup and seed helpers"
```

---

## Task 13: E2E 申請→承認フロー

**Files:**
- Create: `tests/e2e/redemption.spec.ts`

- [ ] **Step 1: 実装**

`tests/e2e/redemption.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { resetForE2E, seedE2EReward, seedPoints } from './fixtures/setup';
import { createServiceClient } from '@/src/lib/supabase/service';

test.beforeEach(async () => {
  await resetForE2E();
  await seedE2EReward('アイス', 10);
  await seedPoints(20);
});

test('子が申請→親が承認→ポイント減少', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name="pin"]', '1234');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/');

  await page.getByRole('link', { name: /ごほうびをみる/ }).click();
  await expect(page).toHaveURL('/rewards');
  await expect(page.getByText('E2E-reward:アイス')).toBeVisible();

  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'もらう' }).click();

  await expect(page.getByRole('heading', { name: '申請中' })).toBeVisible();

  // 親側の承認を Service Role で直接実行（親の E2E ログインは parent-login.spec.ts 側で別途担保）
  const supabase = createServiceClient();
  const { data: req } = await supabase
    .from('redemption_requests')
    .select('id')
    .eq('status', 'pending')
    .single();
  if (!req) throw new Error('pending request not found');

  await supabase
    .from('redemption_requests')
    .update({ status: 'approved', resolved_at: new Date().toISOString() })
    .eq('id', req.id);
  await supabase.from('points_ledger').insert({ delta: -10, reason: 'redemption', ref_id: req.id });

  await page.goto('/rewards');
  await expect(page.getByText('10 pt')).toBeVisible();
  await expect(page.getByText('もらったよ')).toBeVisible();
});
```

- [ ] **Step 2: 実行**

Run: `npx playwright test redemption.spec.ts --reporter=list`
Expected: 1 passed.

- [ ] **Step 3: コミット**

```bash
git add tests/e2e/redemption.spec.ts
git commit -m "test(e2e): add redemption approval flow"
```

---

## Task 14: E2E 却下フロー

**Files:**
- Create: `tests/e2e/redemption-reject.spec.ts`

- [ ] **Step 1: 実装**

`tests/e2e/redemption-reject.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { resetForE2E, seedE2EReward } from './fixtures/setup';
import { createServiceClient } from '@/src/lib/supabase/service';

test.beforeEach(async () => {
  await resetForE2E();
  await seedE2EReward('おかし', 20);
});

test('申請が親により却下され、理由が子画面に表示される', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name="pin"]', '1234');
  await page.click('button[type="submit"]');

  await page.goto('/rewards');
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'もらう' }).click();
  await expect(page.getByRole('heading', { name: '申請中' })).toBeVisible();

  // 親が Service Role で却下
  const supabase = createServiceClient();
  const { data: req } = await supabase
    .from('redemption_requests')
    .select('id')
    .eq('status', 'pending')
    .single();
  if (!req) throw new Error('pending request not found');
  await supabase
    .from('redemption_requests')
    .update({
      status: 'rejected',
      resolved_at: new Date().toISOString(),
      parent_note: 'ごはん食べてから',
    })
    .eq('id', req.id);

  await page.goto('/rewards');
  await expect(page.getByText('もらえなかった')).toBeVisible();
  await expect(page.getByText('ごはん食べてから')).toBeVisible();
});
```

- [ ] **Step 2: 実行**

Run: `npx playwright test redemption-reject.spec.ts --reporter=list`
Expected: 1 passed.

- [ ] **Step 3: コミット**

```bash
git add tests/e2e/redemption-reject.spec.ts
git commit -m "test(e2e): add redemption rejection flow"
```

---

## Task 15: E2E キャンセルフロー

**Files:**
- Create: `tests/e2e/redemption-cancel.spec.ts`

- [ ] **Step 1: 実装**

`tests/e2e/redemption-cancel.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { resetForE2E, seedE2EReward } from './fixtures/setup';
import { createServiceClient } from '@/src/lib/supabase/service';

test.beforeEach(async () => {
  await resetForE2E();
  await seedE2EReward('ゲーム30分', 50);
});

test('子が申請をキャンセルすると pending が消える', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name="pin"]', '1234');
  await page.click('button[type="submit"]');

  await page.goto('/rewards');
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'もらう' }).click();
  await expect(page.getByRole('heading', { name: '申請中' })).toBeVisible();

  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'キャンセル' }).click();

  await expect(page.getByRole('heading', { name: '申請中' })).not.toBeVisible();

  // DB側でもpendingが存在しないことを確認
  const supabase = createServiceClient();
  const { count } = await supabase
    .from('redemption_requests')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'pending');
  expect(count).toBe(0);
});
```

- [ ] **Step 2: 実行**

Run: `npx playwright test redemption-cancel.spec.ts --reporter=list`
Expected: 1 passed.

- [ ] **Step 3: コミット**

```bash
git add tests/e2e/redemption-cancel.spec.ts
git commit -m "test(e2e): add redemption cancel flow"
```

---

## Task 16: E2E カタログCRUD（親ログイン使用）

**Files:**
- Create: `tests/e2e/admin-rewards.spec.ts`

- [ ] **Step 1: 実装**

`tests/e2e/admin-rewards.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { resetForE2E } from './fixtures/setup';

const email = process.env['TEST_PARENT_EMAIL'];
const password = process.env['TEST_PARENT_PASSWORD'];

test.skip(!email || !password, '親アカウント未設定');

test.beforeEach(async () => {
  await resetForE2E();
});

test('親がログインして報酬を追加・編集・無効化できる', async ({ page }) => {
  // 親ログイン
  await page.goto('/admin/login');
  await page.fill('input[name="email"]', email!);
  await page.fill('input[name="password"]', password!);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => url.pathname === '/admin', { timeout: 15_000 });

  // カタログページへ
  await page.getByRole('link', { name: 'ごほうび' }).click();
  await expect(page).toHaveURL('/admin/rewards');

  // 追加
  await page.getByRole('link', { name: '+ 追加' }).click();
  await page.fill('input[name="name"]', 'E2E-reward:テスト報酬');
  await page.fill('input[name="point_cost"]', '15');
  await page.getByRole('button', { name: '作成' }).click();
  await expect(page).toHaveURL('/admin/rewards');
  await expect(page.getByText('E2E-reward:テスト報酬')).toBeVisible();

  // 編集
  await page.getByRole('link', { name: '編集' }).first().click();
  await page.fill('input[name="point_cost"]', '25');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page).toHaveURL('/admin/rewards');
  await expect(page.getByText('25 pt')).toBeVisible();

  // 無効化
  await page.getByRole('button', { name: '無効化' }).first().click();
  await expect(page.getByRole('button', { name: '有効化' }).first()).toBeVisible();
});
```

- [ ] **Step 2: 実行**

Run: `npx playwright test admin-rewards.spec.ts --reporter=list`
Expected: 1 passed（親アカウント未設定なら skip）。

- [ ] **Step 3: コミット**

```bash
git add tests/e2e/admin-rewards.spec.ts
git commit -m "test(e2e): add admin rewards CRUD flow"
```

---

## Task 17: 最終検証

**Files:** なし（検証のみ）

- [ ] **Step 1: ユニットテスト全実行**

Run: `npm test`
Expected: すべて pass（既存 + rewards-status）。

- [ ] **Step 2: 型チェック + Lint**

Run: `npm run typecheck && npm run lint`
Expected: エラーなし。

- [ ] **Step 3: E2E 全実行**

Run: `npx playwright test --reporter=list`
Expected: 既存3本 + 新規4本 = 7本 pass（admin-rewards は環境変数なしで skip の可能性あり）。

- [ ] **Step 4: 手動シナリオ確認**

Run: `npm run dev`

1. 親ログイン → `/admin/rewards/new` で「アイス 10pt」登録
2. 親ログアウト → 子PIN `1234` でログイン
3. 「ごほうびをみる」→ `/rewards` で「アイス」カード表示
4. 「もらう」→ 確認ダイアログ → 申請完了
5. 「申請中」セクションに表示
6. 親ログイン → `/admin/redemptions` で pending 1件
7. 「承認」→ ダッシュボードでポイント減少確認
8. 子側 `/rewards` に戻ると「もらったよ」履歴表示、残高も減少

- [ ] **Step 5: 完了コミット**

```bash
git commit --allow-empty -m "chore: phase 4 rewards and redemption complete"
```

---

## 完了条件（Phase 4）

- [ ] `/admin/rewards/new` で報酬を登録できる
- [ ] `/admin/rewards` で一覧・編集・active toggle ができる
- [ ] 子 `/rewards` でカタログからもらえるごほうびを申請できる
- [ ] 申請は「申請中」セクションに表示、キャンセルできる
- [ ] 親 `/admin/redemptions` で pending 一覧・承認・却下ができる
- [ ] 承認時に `points_ledger` に -cost が記録され、残高が減少
- [ ] 残高不足時は承認ボタン disabled + 警告表示
- [ ] 却下理由 (`parent_note`) が子画面に表示される
- [ ] ダッシュボードに「申請待ち N件」カード、ナビに「申請 (N)」バッジ
- [ ] ユニット + 既存全 pass、新規E2E 4本 pass（admin-rewards は環境依存）
- [ ] typecheck / lint clean

## 次のプランで扱う内容

Phase 5: 親ダッシュボードの可視化（苦手分野 / 学習量 / コンテンツ在庫）+ CSV/JSONバルクインポート + CSVエクスポート
