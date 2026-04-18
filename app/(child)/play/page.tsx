import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createServiceClient } from '@/src/lib/supabase/service';
import { ensureTodayMissionAction, fetchBonusQuestion } from '@/app/actions/mission';
import { PlayClient } from './play-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface PlayPageProps {
  searchParams: Promise<{ bonus?: string }>;
}

export default async function PlayPage({ searchParams }: PlayPageProps) {
  const params = await searchParams;
  const bonus = params.bonus === '1';

  if (bonus) {
    const question = await fetchBonusQuestion();
    if (!question) return <NoQuestions />;
    return (
      <main className="min-h-screen bg-slate-50 p-4">
        <PlayClient
          question={{ id: question.id, stem: question.stem, choices: question.choices }}
          progress={null}
          bonus
        />
      </main>
    );
  }

  const mission = await ensureTodayMissionAction();
  if (!mission) return <NoQuestions />;

  if (mission.completed_at) redirect('/play/complete');

  const nextQuestionId = mission.question_ids[mission.completed_count];
  if (!nextQuestionId) redirect('/play/complete');

  const supabase = createServiceClient();
  const { data: question } = await supabase
    .from('questions')
    .select('id, stem, choices')
    .eq('id', nextQuestionId)
    .single();

  if (!question) return <NoQuestions />;

  return (
    <main className="min-h-screen bg-slate-50 p-4">
      <PlayClient
        question={{ id: question.id, stem: question.stem, choices: question.choices as string[] }}
        progress={{ current: mission.completed_count + 1, total: mission.target_count }}
        bonus={false}
      />
    </main>
  );
}

function NoQuestions() {
  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <Card className="mx-auto max-w-md">
        <CardContent className="p-8 text-center space-y-4">
          <p className="text-xl">まだ問題が登録されていません</p>
          <Link href="/"><Button>ホームへ戻る</Button></Link>
        </CardContent>
      </Card>
    </main>
  );
}
