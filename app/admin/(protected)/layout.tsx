import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/src/lib/supabase/server';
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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <nav className="flex items-center gap-4">
            <span className="font-semibold text-slate-800">rangaku 管理</span>
            <Link
              href="/admin"
              className="text-sm text-slate-600 hover:text-slate-900 transition-colors"
            >
              ダッシュボード
            </Link>
            <Link
              href="/admin/questions/new"
              className="text-sm text-slate-600 hover:text-slate-900 transition-colors"
            >
              問題登録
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
