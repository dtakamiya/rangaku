'use client';

import { useState, useTransition } from 'react';
import { refillStreak } from '@/app/actions/streak';

interface Props {
  disabled: boolean;
  disabledReason: string | undefined;
}

export function RefillButton({ disabled, disabledReason }: Props) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  return (
    <form
      action={(formData) =>
        start(async () => {
          const result = await refillStreak(formData);
          if ('error' in result) {
            setMessage(result.error);
          } else {
            setMessage('補填しました');
            setNote('');
          }
        })
      }
      className="space-y-3"
    >
      <label className="block space-y-1">
        <span className="text-sm text-slate-600">メモ（任意）</span>
        <input
          name="note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          className="w-full rounded border border-slate-300 px-3 py-2"
        />
      </label>
      <button
        type="submit"
        disabled={disabled || pending}
        className="rounded bg-indigo-600 px-4 py-2 text-white disabled:bg-slate-300"
      >
        {pending ? '処理中…' : '今月の補填を使う'}
      </button>
      {disabled && disabledReason ? (
        <p role="status" className="text-sm text-amber-700">
          {disabledReason}
        </p>
      ) : null}
      {message ? (
        <p role="status" aria-live="polite" className="text-sm text-slate-700">
          {message}
        </p>
      ) : null}
    </form>
  );
}
