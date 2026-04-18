'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { submitAnswer, type AnswerResult } from '@/app/actions/answer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface Props {
  question: { id: string; stem: string; choices: string[] };
}

export function PlayClient({ question }: Props) {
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
        });
        setResult(r);
      } catch (e) {
        alert('エラーが発生しました: ' + (e as Error).message);
      }
    });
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
              <p>
                正解は:{' '}
                <span className="font-bold">{question.choices[result.correct_index]}</span>
              </p>
            )}
            {result.explanation && (
              <div className="bg-slate-100 p-4 rounded text-left">
                <p className="text-sm text-slate-600 mb-1">解説</p>
                <p>{result.explanation}</p>
              </div>
            )}
            <div className="flex gap-4 justify-center pt-4">
              <Link href="/">
                <Button variant="outline">ホーム</Button>
              </Link>
              <Link href="/play">
                <Button>次の問題</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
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
