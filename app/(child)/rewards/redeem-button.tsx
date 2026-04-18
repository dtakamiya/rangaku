'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { submitRedemption } from '@/app/actions/redemption';

interface RedeemButtonProps {
  rewardId: string;
  cost: number;
  balance: number;
  disabled: boolean;
  hasPending: boolean;
}

export function RedeemButton({
  rewardId,
  cost,
  balance,
  disabled,
  hasPending,
}: RedeemButtonProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const label = hasPending
    ? '処理待ち'
    : balance < cost
      ? 'ポイントがたりない'
      : `${cost} pt でもらう`;

  const handleClick = () => {
    setError(null);
    startTransition(async () => {
      const result = await submitRedemption(rewardId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="space-y-1">
      <Button
        className="w-full h-12 text-base"
        disabled={disabled || pending}
        onClick={handleClick}
      >
        {pending ? '申請ちゅう…' : label}
      </Button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
