import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { PlayClient } from './play-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default async function PlayPage() {
  const supabase = createServiceClient();

  const { data: question } = await supabase
    .from('questions')
    .select('id, stem, choices, difficulty')
    .eq('active', true)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!question) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <Card className="mx-auto max-w-md">
          <CardContent className="p-8 text-center space-y-4">
            <p className="text-xl">まだ問題が登録されていません</p>
            <Link href="/">
              <Button>ホームへ戻る</Button>
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4">
      <PlayClient
        question={{
          id: question.id,
          stem: question.stem,
          choices: question.choices as string[],
        }}
      />
    </main>
  );
}
