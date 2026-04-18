import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  STATUS_LABELS,
  STATUS_VARIANTS,
  type ReqStatus,
} from '@/src/lib/rewards/status';
import { RedeemButton } from './redeem-button';

type RewardRow = {
  id: string;
  name: string;
  description: string | null;
  point_cost: number;
};

type RequestRow = {
  id: string;
  reward_id: string;
  point_cost_snapshot: number;
  status: ReqStatus;
  requested_at: string;
  resolved_at: string | null;
  parent_note: string | null;
  reward: { name: string } | null;
};

export default async function ChildRewardsPage() {
  const supabase = createServiceClient();

  const [{ data: rewards }, { data: balanceRow }, { data: requests }] = await Promise.all([
    supabase
      .from('reward_catalog')
      .select('id, name, description, point_cost')
      .eq('active', true)
      .order('point_cost', { ascending: true }),
    supabase.from('points_balance').select('balance').single(),
    supabase
      .from('redemption_requests')
      .select(
        'id, reward_id, point_cost_snapshot, status, requested_at, resolved_at, parent_note, reward:reward_catalog(name)',
      )
      .order('requested_at', { ascending: false })
      .limit(20),
  ]);

  const balance = balanceRow?.balance ?? 0;
  const rewardList = (rewards ?? []) as RewardRow[];
  const requestList = (requests ?? []) as RequestRow[];
  const pendingRewardIds = new Set(
    requestList.filter((r) => r.status === 'pending').map((r) => r.reward_id),
  );
  const history = requestList.filter((r) => r.status !== 'pending');

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">ごほうびカタログ</h1>
          <Link href="/">
            <Button variant="outline">ホームへ</Button>
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">いまのポイント</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-4xl font-bold text-center">{balance} pt</p>
          </CardContent>
        </Card>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">もらえるごほうび</h2>
          {rewardList.length === 0 && (
            <div className="bg-white rounded p-8 text-center text-slate-500">
              まだごほうびがないよ
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {rewardList.map((r) => {
              const hasPending = pendingRewardIds.has(r.id);
              const insufficient = balance < r.point_cost;
              const disabled = hasPending || insufficient;
              return (
                <Card
                  key={r.id}
                  className={
                    hasPending
                      ? 'border-orange-300 bg-orange-50'
                      : insufficient
                        ? 'opacity-70'
                        : ''
                  }
                >
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-lg">{r.name}</CardTitle>
                      {hasPending && (
                        <span className="shrink-0 text-xs px-2 py-1 rounded bg-orange-100 text-orange-700">
                          処理待ち
                        </span>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {r.description && (
                      <p className="text-sm text-slate-600">{r.description}</p>
                    )}
                    <p className="text-2xl font-bold">{r.point_cost} pt 必要</p>
                    <RedeemButton
                      rewardId={r.id}
                      cost={r.point_cost}
                      balance={balance}
                      disabled={disabled}
                      hasPending={hasPending}
                    />
                    {insufficient && !hasPending && (
                      <p className="text-xs text-red-600">
                        あと {r.point_cost - balance} pt たりないよ
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {history.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">これまでの申請</h2>
            <div className="space-y-2">
              {history.map((req) => {
                const variant = STATUS_VARIANTS[req.status];
                const rewardName = req.reward?.name ?? '(削除済)';
                return (
                  <div
                    key={req.id}
                    className={`border rounded p-3 ${variant.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium">
                          {rewardName}{' '}
                          <span className="text-sm text-slate-600">
                            {req.point_cost_snapshot} pt
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          申請: {new Date(req.requested_at).toLocaleString('ja-JP')}
                          {req.resolved_at &&
                            ` / 確定: ${new Date(req.resolved_at).toLocaleString('ja-JP')}`}
                        </div>
                        {req.parent_note && (
                          <div className="text-sm text-slate-700 mt-1">
                            コメント: {req.parent_note}
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-xs px-2 py-1 rounded ${variant.badge}`}
                      >
                        {STATUS_LABELS[req.status]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
