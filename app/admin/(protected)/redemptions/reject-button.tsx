'use client';

import { useState, useTransition } from 'react';
import { rejectRedemption } from '@/app/actions/redemptions';
import { Button } from '@/components/ui/button';

export function RejectButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [isPending, startTransition] = useTransition();

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        却下
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <input
        className="border rounded px-2 py-1 text-sm"
        placeholder="理由（任意）"
        value={note}
        maxLength={500}
        onChange={e => setNote(e.target.value)}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={isPending}
        onClick={() => {
          startTransition(async () => {
            try {
              await rejectRedemption(id, note);
              setOpen(false);
              setNote('');
            } catch (e) {
              alert('エラー: ' + (e as Error).message);
            }
          });
        }}
      >
        確定
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        やめる
      </Button>
    </div>
  );
}
