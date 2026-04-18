'use client';

import { useTransition } from 'react';
import { approveRedemption } from '@/app/actions/redemptions';
import { Button } from '@/components/ui/button';

export function ApproveButton({
  id,
  disabled,
}: {
  id: string;
  disabled?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      disabled={disabled || isPending}
      onClick={() => {
        startTransition(async () => {
          try {
            await approveRedemption(id);
          } catch (e) {
            alert('エラー: ' + (e as Error).message);
          }
        });
      }}
    >
      承認
    </Button>
  );
}
