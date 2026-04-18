'use client';

import { createReward } from '@/app/actions/rewards';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

export default function NewRewardPage() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">ごほうびを追加</h1>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      <form action={createReward} className="space-y-4 bg-white p-6 rounded shadow">
        <div className="space-y-2">
          <Label htmlFor="name">名前</Label>
          <Input id="name" name="name" required maxLength={100} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">説明（任意）</Label>
          <textarea
            id="description"
            name="description"
            maxLength={500}
            className="w-full border rounded p-2 text-sm"
            rows={3}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="point_cost">コスト（pt）</Label>
          <Input id="point_cost" name="point_cost" type="number" min={1} required />
        </div>
        <div className="flex gap-2">
          <Button type="submit">作成</Button>
          <Link href="/admin/rewards">
            <Button type="button" variant="outline">キャンセル</Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
