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
