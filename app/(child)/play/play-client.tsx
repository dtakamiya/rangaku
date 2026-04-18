'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { submitAnswer, type AnswerResult } from '@/app/actions/answer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface Props {
  question: { id: string; stem: string; choices: string[] };
  progress: { current: number; total: number } | null;
  bonus: boolean;
}

export function PlayClient({ question, progress, bonus }: Props) {
  const router = useRouter();
  const [startedAt] = useState(() => Date.now());
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSelect = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    const responseMs = Date.now() - startedAt;
    startTransition(async () => {
      try {
        const r = await submitAnswer({
          question_id: question.id,
          selected_index: idx,
          response_ms: responseMs,
          bonus,
        });
        setResult(r);
      } catch (e) {
        alert('エラーが発生しました: ' + (e as Error).message);
      }
    });
  };

  const handleNext = () => {
    if (!result) return;
    if (!bonus && result.is_mission_complete) {
      router.push('/play/complete');
      return;
    }
    router.push(bonus ? '/play?bonus=1' : '/play');
  };

  if (result) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <div className={`text-6xl ${result.is_correct ? 'text-green-600' : 'text-red-600'}`}>
              {result.is_correct ? '◯' : '✕'}
            </div>
            <p className="text-2xl font-bold">
              {result.is_correct ? `+${result.earned_points} pt` : 'ざんねん...'}
            </p>
            {!result.is_correct && (
              <p>正解は: <span className="font-bold">{question.choices[result.correct_index]}</span></p>
            )}
            {result.explanation && (
              <div className="bg-slate-100 p-4 rounded text-left">
                <p className="text-sm text-slate-600 mb-1">解説</p>
                <p>{result.explanation}</p>
              </div>
            )}
            <div className="flex gap-4 justify-center pt-4">
              <Link href="/"><Button variant="outline">ホーム</Button></Link>
              <Button onClick={handleNext}>
                {!bonus && result.is_mission_complete ? '完了画面へ' : '次の問題'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-center text-slate-600">
        {bonus ? 'おまけ学習' : progress ? `${progress.current} / ${progress.total}` : ''}
      </div>
      <Card>
        <CardContent className="p-6 md:p-8">
          <p className="text-xl md:text-2xl leading-relaxed">{question.stem}</p>
        </CardContent>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        {question.choices.map((c, i) => (
          <Button
            key={i}
            size="lg"
            variant="outline"
            disabled={selected !== null || isPending}
            onClick={() => handleSelect(i)}
            className={`h-20 text-lg md:text-xl whitespace-normal ${
              selected === i ? 'ring-2 ring-blue-500' : ''
            }`}
          >
            {c}
          </Button>
        ))}
      </div>
    </div>
  );
}
