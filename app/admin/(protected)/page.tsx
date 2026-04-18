import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { todayJst } from '@/src/lib/time/jst';
import { findEmptySubjects } from '@/src/lib/admin/inventoryWarning';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function jstDateStringFromIso(iso: string): string {
  const d = new Date(new Date(iso).getTime() + JST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

type WeakTopic = {
  topicId: string;
  topicName: string;
  subjectName: string;
  total: number;
  correct: number;
  rate: number;
};

type DailyBucket = {
  date: string;
  answered: number;
  correct: number;
};

type HeatCell = {
  subjectId: string;
  subjectName: string;
  subjectOrder: number;
  topicId: string;
  topicName: string;
  topicOrder: number;
  count: number;
};

export default async function AdminDashboardPage() {
  const supabase = createServiceClient();
  const today = todayJst(new Date());

  const now = Date.now();
  const thirtyDaysAgoIso = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    { count: questionCount },
    { count: answerCount },
    { data: balance },
    { data: mission },
    { data: streak },
    { count: pendingCount },
    { data: recent },
    { data: inventory },
    { data: allSubjects },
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
    supabase
      .from('answer_records')
      .select('answered_at, is_correct, questions(id, topic_id, topics(id, name, subjects(id, name)))')
      .gte('answered_at', thirtyDaysAgoIso),
    supabase
      .from('questions')
      .select('id, topics(id, name, order_idx, subjects(id, name, order_idx))')
      .eq('active', true),
    supabase
      .from('subjects')
      .select('id, name, order_idx')
      .order('order_idx', { ascending: true }),
  ]);

  const missionLabel = !mission
    ? '未開始'
    : mission.completed_at
      ? `完遂 ✓ (${mission.completed_count}/${mission.target_count})`
      : `進行中 ${mission.completed_count}/${mission.target_count}`;

  const hasPending = (pendingCount ?? 0) > 0;

  // --- (a) 苦手分野: topic 別正答率ワースト5 (最低3問以上) ---
  const topicStats = new Map<string, WeakTopic>();
  type RecentRow = {
    answered_at: string;
    is_correct: boolean;
    questions: {
      id: string;
      topic_id: string;
      topics: {
        id: string;
        name: string;
        subjects: { id: string; name: string } | null;
      } | null;
    } | null;
  };
  for (const row of (recent ?? []) as unknown as RecentRow[]) {
    const topic = row.questions?.topics;
    if (!topic) continue;
    const key = topic.id;
    const prev = topicStats.get(key) ?? {
      topicId: topic.id,
      topicName: topic.name,
      subjectName: topic.subjects?.name ?? '—',
      total: 0,
      correct: 0,
      rate: 0,
    };
    prev.total += 1;
    if (row.is_correct) prev.correct += 1;
    prev.rate = prev.correct / prev.total;
    topicStats.set(key, prev);
  }
  const weakTopics = Array.from(topicStats.values())
    .filter((t) => t.total >= 3)
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 5);

  // --- (b) 学習量: 過去30日の日次集計 ---
  const dailyMap = new Map<string, DailyBucket>();
  // 30日分のキーを初期化（抜けを埋める）
  for (let i = 29; i >= 0; i--) {
    const ts = new Date(now - i * 24 * 60 * 60 * 1000).toISOString();
    const key = jstDateStringFromIso(ts);
    dailyMap.set(key, { date: key, answered: 0, correct: 0 });
  }
  for (const row of (recent ?? []) as unknown as RecentRow[]) {
    const key = jstDateStringFromIso(row.answered_at);
    const bucket = dailyMap.get(key);
    if (!bucket) continue;
    bucket.answered += 1;
    if (row.is_correct) bucket.correct += 1;
  }
  const dailyBuckets = Array.from(dailyMap.values());
  const maxAnswered = Math.max(1, ...dailyBuckets.map((b) => b.answered));

  // --- (c) コンテンツ在庫: subject x topic のヒートマップ ---
  type InventoryRow = {
    id: string;
    topics: {
      id: string;
      name: string;
      order_idx: number;
      subjects: { id: string; name: string; order_idx: number } | null;
    } | null;
  };
  const cellMap = new Map<string, HeatCell>();
  for (const row of (inventory ?? []) as unknown as InventoryRow[]) {
    const topic = row.topics;
    const subject = topic?.subjects;
    if (!topic || !subject) continue;
    const key = `${subject.id}:${topic.id}`;
    const prev = cellMap.get(key) ?? {
      subjectId: subject.id,
      subjectName: subject.name,
      subjectOrder: subject.order_idx,
      topicId: topic.id,
      topicName: topic.name,
      topicOrder: topic.order_idx,
      count: 0,
    };
    prev.count += 1;
    cellMap.set(key, prev);
  }
  const cells = Array.from(cellMap.values()).sort((a, b) => {
    if (a.subjectOrder !== b.subjectOrder) return a.subjectOrder - b.subjectOrder;
    return a.topicOrder - b.topicOrder;
  });
  const subjects: { id: string; name: string; order: number }[] = [];
  const subjectSeen = new Set<string>();
  for (const c of cells) {
    if (!subjectSeen.has(c.subjectId)) {
      subjectSeen.add(c.subjectId);
      subjects.push({ id: c.subjectId, name: c.subjectName, order: c.subjectOrder });
    }
  }
  const maxInventory = Math.max(1, ...cells.map((c) => c.count));

  const emptySubjects = findEmptySubjects(
    (allSubjects ?? []) as { id: string; name: string; order_idx: number }[],
    (inventory ?? []) as unknown as { topics: { subjects: { id: string } | null } | null }[],
  );

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">ダッシュボード</h1>

      <ul className="grid gap-4 md:grid-cols-3">
        <SummaryCard title="登録問題数" value={String(questionCount ?? 0)} />
        <SummaryCard title="総回答数" value={String(answerCount ?? 0)} />
        <SummaryCard title="現在のポイント" value={String(balance?.balance ?? 0)} />
        <SummaryCard title="今日のミッション" value={missionLabel} />
        <SummaryCard
          title="ストリーク"
          value={`🔥 ${streak?.current_days ?? 0}日 / ❄ ${streak?.freeze_tokens ?? 0}個`}
        />
        <Link href="/admin/redemptions">
          <li
            className={`rounded p-4 shadow cursor-pointer ${
              hasPending ? 'bg-red-50 border border-red-300' : 'bg-white'
            }`}
          >
            <p className="text-sm text-slate-600">申請待ち</p>
            <p className="text-2xl font-bold">{pendingCount ?? 0}件</p>
          </li>
        </Link>
      </ul>

      <section className="space-y-3">
        <header className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">苦手分野ワースト5（過去30日）</h2>
          <span className="text-xs text-slate-500">対象: 3問以上回答したトピック</span>
        </header>
        {weakTopics.length === 0 ? (
          <p className="text-sm text-slate-500">まだ十分なデータがありません。</p>
        ) : (
          <div className="overflow-hidden rounded border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2 w-10">#</th>
                  <th className="px-3 py-2">科目</th>
                  <th className="px-3 py-2">トピック</th>
                  <th className="px-3 py-2 text-right">回答数</th>
                  <th className="px-3 py-2 text-right">正答</th>
                  <th className="px-3 py-2 text-right">正答率</th>
                </tr>
              </thead>
              <tbody>
                {weakTopics.map((t, idx) => (
                  <tr key={t.topicId} className="border-t border-slate-100">
                    <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2">{t.subjectName}</td>
                    <td className="px-3 py-2 font-medium">{t.topicName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{t.total}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{t.correct}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold text-red-600">
                      {(t.rate * 100).toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <header className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">学習量（過去30日）</h2>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-4 rounded bg-indigo-500" /> 回答数
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-4 rounded bg-emerald-500" /> 正答数
            </span>
          </div>
        </header>
        <DailyChart buckets={dailyBuckets} maxAnswered={maxAnswered} />
      </section>

      {emptySubjects.length > 0 && (
        <aside
          role="status"
          className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          在庫が0件の科目があります: {emptySubjects.map((s) => s.name).join('、')}
        </aside>
      )}

      <section className="space-y-3">
        <header className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">コンテンツ在庫（active）</h2>
          <Link
            href="/admin/export"
            className="text-sm text-indigo-600 hover:text-indigo-800 underline-offset-2 hover:underline"
          >
            全データCSVダウンロード
          </Link>
        </header>
        {cells.length === 0 ? (
          <p className="text-sm text-slate-500">アクティブな問題がありません。</p>
        ) : (
          <div className="overflow-auto rounded border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2">科目</th>
                  <th className="px-3 py-2">トピック</th>
                  <th className="px-3 py-2 text-right w-28">問題数</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((s) => {
                  const topicCells = cells.filter((c) => c.subjectId === s.id);
                  return topicCells.map((c, idx) => (
                    <tr key={c.topicId} className="border-t border-slate-100">
                      {idx === 0 ? (
                        <td
                          className="px-3 py-2 font-semibold align-top"
                          rowSpan={topicCells.length}
                        >
                          {s.name}
                        </td>
                      ) : null}
                      <td className="px-3 py-2">{c.topicName}</td>
                      <td className="px-3 py-2 text-right">
                        <HeatBadge count={c.count} max={maxInventory} />
                      </td>
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function SummaryCard({ title, value }: { title: string; value: string }) {
  return (
    <li className="bg-white rounded p-4 shadow">
      <p className="text-sm text-slate-600">{title}</p>
      <p className="text-2xl font-bold">{value}</p>
    </li>
  );
}

function HeatBadge({ count, max }: { count: number; max: number }) {
  const intensity = Math.min(1, count / max);
  // tailwind safe: 5段階 (count>=1 必須)
  const bucket =
    count === 0
      ? 'bg-slate-100 text-slate-500'
      : intensity < 0.2
        ? 'bg-indigo-100 text-indigo-900'
        : intensity < 0.4
          ? 'bg-indigo-200 text-indigo-900'
          : intensity < 0.6
            ? 'bg-indigo-300 text-indigo-900'
            : intensity < 0.8
              ? 'bg-indigo-400 text-white'
              : 'bg-indigo-600 text-white';
  return (
    <span className={`inline-block min-w-10 rounded px-2 py-0.5 text-xs font-semibold tabular-nums ${bucket}`}>
      {count}
    </span>
  );
}

function DailyChart({
  buckets,
  maxAnswered,
}: {
  buckets: DailyBucket[];
  maxAnswered: number;
}) {
  const W = 600;
  const H = 140;
  const padX = 24;
  const padY = 12;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;
  const step = buckets.length > 1 ? innerW / (buckets.length - 1) : 0;

  const toPoint = (value: number, idx: number): string => {
    const x = padX + step * idx;
    const y = padY + innerH - (value / maxAnswered) * innerH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };

  const answeredPath = buckets.map((b, i) => toPoint(b.answered, i)).join(' ');
  const correctPath = buckets.map((b, i) => toPoint(b.correct, i)).join(' ');

  const totalAnswered = buckets.reduce((sum, b) => sum + b.answered, 0);
  const totalCorrect = buckets.reduce((sum, b) => sum + b.correct, 0);

  return (
    <div className="space-y-2 rounded border border-slate-200 bg-white p-4">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-36"
        role="img"
        aria-label="過去30日の学習量推移"
      >
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#e2e8f0" />
        <line x1={padX} y1={padY} x2={padX} y2={H - padY} stroke="#e2e8f0" />
        <polyline fill="none" stroke="#6366f1" strokeWidth="2" points={answeredPath} />
        <polyline fill="none" stroke="#10b981" strokeWidth="2" points={correctPath} />
      </svg>
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          {buckets[0]?.date} 〜 {buckets[buckets.length - 1]?.date}
        </span>
        <span className="tabular-nums">
          合計 {totalAnswered}問 / 正答 {totalCorrect}問 (
          {totalAnswered > 0 ? ((totalCorrect / totalAnswered) * 100).toFixed(1) : '0.0'}%)
        </span>
      </div>
    </div>
  );
}
