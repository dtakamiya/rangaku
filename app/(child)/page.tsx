import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { evaluateStreakOnAccess, fetchTodayMission } from '@/app/actions/mission';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FontSizeToggle } from '@/src/components/child/font-size-toggle';
import { SoundMuteToggle } from '@/src/components/child/sound-feedback';

export default async function HomePage() {
  const profileId = await getChildSession();
  const supabase = createServiceClient();

  const [streak, mission, { data: profile }, { data: balance }] = await Promise.all([
    evaluateStreakOnAccess(),
    fetchTodayMission(),
    supabase.from('profiles').select('display_name').eq('id', profileId!).single(),
    supabase.from('points_balance').select('balance').single(),
  ]);

  const missionCompleted = mission?.completed_at != null;
  const ctaLabel = !mission
    ? '学習をはじめる'
    : missionCompleted
      ? 'おまけ学習'
      : `つづきをやる（${mission.completed_count}/${mission.target_count}）`;
  const ctaHref = missionCompleted ? '/play?bonus=1' : '/play';

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-bold text-center">
          {profile?.display_name ?? ''} さん、こんにちは！
        </h1>

        {streak.freezeConsumed > 0 && (
          <Card className="border-blue-300 bg-blue-50">
            <CardContent className="p-4 text-center">
              ❄ {streak.freezeConsumed}日ぶんのfreezeを使ったよ（残り{streak.freezeTokens}個）
            </CardContent>
          </Card>
        )}
        {streak.grantedFreeze && streak.freezeConsumed === 0 && (
          <Card className="border-emerald-300 bg-emerald-50">
            <CardContent className="p-4 text-center">
              ❄ 今月のfreezeをもらったよ（合計{streak.freezeTokens}個）
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle className="text-base">ポイント</CardTitle></CardHeader>
            <CardContent>
              <p className="text-4xl font-bold text-center">{balance?.balance ?? 0} pt</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">連続</CardTitle></CardHeader>
            <CardContent>
              <p className="text-4xl font-bold text-center">
                {streak.currentDays > 0 ? `🔥 ${streak.currentDays}日` : '—'}
              </p>
            </CardContent>
          </Card>
        </div>

        {mission && (
          <Card>
            <CardHeader><CardTitle>今日のミッション</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl text-center">
                {mission.completed_count} / {mission.target_count}
                {missionCompleted && ' ✓'}
              </p>
            </CardContent>
          </Card>
        )}

        <Link href={ctaHref}>
          <Button className="w-full h-20 text-2xl">{ctaLabel}</Button>
        </Link>

        <div className="pt-4 flex flex-col items-center gap-3">
          <FontSizeToggle />
          <SoundMuteToggle />
        </div>
      </div>
    </main>
  );
}
