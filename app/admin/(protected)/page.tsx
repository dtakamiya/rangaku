import { createServiceClient } from '@/src/lib/supabase/service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default async function AdminDashboardPage() {
  const supabase = createServiceClient();

  const [questionsResult, answersResult, balanceResult] = await Promise.all([
    supabase.from('questions').select('id', { count: 'exact', head: true }),
    supabase.from('answer_records').select('id', { count: 'exact', head: true }),
    supabase.from('points_balance').select('balance').single(),
  ]);

  const questionsCount = questionsResult.count ?? 0;
  const answersCount = answersResult.count ?? 0;
  const pointsBalance = balanceResult.data?.balance ?? 0;

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-800 mb-6">ダッシュボード</h1>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500">登録問題数</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-slate-800">{questionsCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500">総回答数</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-slate-800">{answersCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-slate-500">現在のポイント</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-slate-800">{pointsBalance} pt</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
