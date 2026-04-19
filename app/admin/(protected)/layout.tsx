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
            <Link href="/admin/questions/import" className="text-sm text-slate-600 hover:text-slate-900">
              一括登録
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
            <Link href="/admin/streak" className="text-sm text-slate-600 hover:text-slate-900">
              ストリーク補填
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
