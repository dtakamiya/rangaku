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
