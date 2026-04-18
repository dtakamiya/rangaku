import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { fetchTodayMission } from '@/app/actions/mission';
import { jstDayStartUtcIso } from '@/src/lib/time/jst';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default async function CompletePage() {
  const mission = await fetchTodayMission();
  if (!mission || !mission.completed_at) redirect('/play');

  const supabase = createServiceClient();

  const [{ data: ledger }, { data: streak }] = await Promise.all([
    supabase
      .from('points_ledger')
      .select('delta, reason, ref_id')
      .gte('created_at', jstDayStartUtcIso(mission.date)),
    supabase.from('streaks').select('current_days').limit(1).single(),
  ]);

  const rows = ledger ?? [];
  const correctTotal = rows
    .filter(r => r.reason === 'correct_answer')
    .reduce((s, r) => s + r.delta, 0);
  const missionBonus = rows
    .filter(r => r.reason === 'mission_complete' && r.ref_id === mission.id)
    .reduce((s, r) => s + r.delta, 0);
  const weeklyBonus = rows
    .filter(r => r.reason === 'weekly_perfect' && r.ref_id === mission.id)
    .reduce((s, r) => s + r.delta, 0);

  const total = correctTotal + missionBonus + weeklyBonus;

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-xl space-y-6">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <p className="text-3xl font-bold">今日のぶんおわった！</p>
            <p className="text-5xl">🎉</p>
            <div className="text-left space-y-2 pt-4 border-t">
              <Row label="正解ポイント" value={`+${correctTotal} pt`} />
              <Row label="ミッションボーナス" value={`+${missionBonus} pt`} />
              {weeklyBonus > 0 && <Row label="週次かんきんボーナス" value={`+${weeklyBonus} pt`} />}
              <div className="flex justify-between text-xl font-bold pt-2 border-t">
                <span>合計</span><span>+{total} pt</span>
              </div>
            </div>
            {streak?.current_days && streak.current_days > 0 && (
              <p className="text-xl pt-4">🔥 {streak.current_days}日連続達成！</p>
            )}
            <div className="flex gap-4 justify-center pt-4">
              <Link href="/"><Button variant="outline">ホーム</Button></Link>
              <Link href="/play?bonus=1"><Button>おまけ学習</Button></Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span><span>{value}</span>
    </div>
  );
}
