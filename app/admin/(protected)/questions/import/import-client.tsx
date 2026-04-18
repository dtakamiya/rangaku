'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { bulkImportQuestions, type BulkImportResult } from '@/app/actions/questions';

const SAMPLE = [
  {
    subject: '国語',
    topic: '漢字',
    stem: '「勉強」の読みは？',
    choices: ['べんきょう', 'べんぎょう', 'べんきゅう', 'へんきょう'],
    correct_index: 0,
    difficulty: 1,
    explanation: '音読み + 音読み',
  },
];

export function ImportClient() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState<string>(JSON.stringify(SAMPLE, null, 2));
  const [result, setResult] = useState<BulkImportResult | null>(null);

  const handleSubmit = () => {
    setResult(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set('payload', text);
      const res = await bulkImportQuestions(fd);
      setResult(res);
      if (res.ok) router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <label htmlFor="import-payload" className="sr-only">
        インポートJSON
      </label>
      <textarea
        id="import-payload"
        name="payload"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={18}
        spellCheck={false}
        className="w-full font-mono text-xs rounded-lg border border-input bg-white p-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        placeholder='[{"subject":"国語","topic":"漢字","stem":"...","choices":["a","b","c","d"],"correct_index":0,"difficulty":2}]'
      />
      <div className="flex items-center gap-3">
        <Button onClick={handleSubmit} disabled={pending}>
          {pending ? '登録中…' : 'まとめて登録'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setText(JSON.stringify(SAMPLE, null, 2))}
          disabled={pending}
        >
          サンプルに戻す
        </Button>
      </div>
      {result && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            result.ok
              ? 'bg-green-50 border-green-200 text-green-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {result.ok ? (
            <p>{result.inserted}件の問題を登録しました。</p>
          ) : (
            <div className="space-y-2">
              <p>
                登録に失敗しました（成功: {result.inserted}件 / エラー: {result.errors.length}件）
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {result.errors.slice(0, 20).map((err, i) => (
                  <li key={i}>
                    {err.index >= 0 ? `#${err.index + 1}: ` : ''}
                    {err.message}
                  </li>
                ))}
                {result.errors.length > 20 && (
                  <li>…他 {result.errors.length - 20} 件</li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
