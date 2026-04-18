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
