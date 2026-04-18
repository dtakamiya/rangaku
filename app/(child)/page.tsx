import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default async function HomePage() {
  const profileId = await getChildSession();
  const supabase = createServiceClient();

  const [{ data: profile }, { data: balance }] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', profileId!).single(),
    supabase.from('points_balance').select('balance').single(),
  ]);

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-bold text-center">
          {profile?.display_name ?? ''} さん、こんにちは！
        </h1>

        <Card>
          <CardHeader>
            <CardTitle>現在のポイント</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-5xl font-bold text-center">
              {balance?.balance ?? 0} pt
            </p>
          </CardContent>
        </Card>

        <Link href="/play">
          <Button className="w-full h-20 text-2xl">学習をはじめる</Button>
        </Link>
      </div>
    </main>
  );
}
