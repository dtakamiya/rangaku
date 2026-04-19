import { createServiceClient } from '@/src/lib/supabase/service';
import { canRefillThisMonth } from '@/src/lib/streak/refill';
import { RefillButton } from './refill-button';

export default async function StreakRefillPage() {
  const supabase = createServiceClient();

  const [streakRes, logRes] = await Promise.all([
    supabase.from('streaks').select('current_days, longest_days, last_completed_date').limit(1).single(),
    supabase
      .from('streak_refill_log')
      .select('refilled_at')
      .order('refilled_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (streakRes.error) {
    console.error('[streak page] streaks read failed', streakRes.error);
    throw new Error('ストリークの取得に失敗しました');
  }
  if (logRes.error) {
    console.error('[streak page] refill log read failed', logRes.error);
    throw new Error('補填ログの取得に失敗しました');
  }
  const streak = streakRes.data;
  const lastLog = logRes.data;

  const verdict = canRefillThisMonth({
    lastRefilledIso: lastLog?.refilled_at ?? null,
    nowMs: Date.now(),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">ストリーク補填</h1>
      <p className="text-sm text-slate-600">
        病気や旅行など特別な事情で学習できなかった日を 1 日分補填します（月 1 回まで）。
      </p>
      <div className="rounded border border-slate-200 bg-white p-4">
        <p className="text-sm text-slate-600">現在のストリーク</p>
        <p className="text-2xl font-bold">🔥 {streak?.current_days ?? 0} 日</p>
        <p className="text-xs text-slate-500">最長 {streak?.longest_days ?? 0} 日</p>
      </div>
      <RefillButton
        disabled={!verdict.allowed}
        disabledReason={verdict.allowed ? undefined : verdict.reason}
      />
    </div>
  );
}
