'use client';

import { useTransition } from 'react';
import { setRewardActive } from '@/app/actions/rewards';
import { Button } from '@/components/ui/button';

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant={active ? 'outline' : 'default'}
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          try {
            await setRewardActive(id, !active);
          } catch (e) {
            alert('エラー: ' + (e as Error).message);
          }
        });
      }}
    >
      {active ? '無効化' : '有効化'}
    </Button>
  );
}
