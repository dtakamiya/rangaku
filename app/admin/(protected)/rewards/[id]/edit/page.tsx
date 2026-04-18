'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { updateReward } from '@/app/actions/rewards';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useEffect, useState } from 'react';

interface Props {
  params: Promise<{ id: string }>;
}

interface Reward {
  id: string;
  name: string;
  description: string | null;
  point_cost: number;
}

export default function EditRewardPage({ params }: Props) {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');
  const [reward, setReward] = useState<Reward | null>(null);
  const [loading, setLoading] = useState(true);
  const [paramId, setParamId] = useState<string>('');

  useEffect(() => {
    params.then(({ id }) => {
      setParamId(id);
      fetchReward(id);
    });
  }, [params]);

  async function fetchReward(id: string) {
    try {
      const response = await fetch(`/api/admin/rewards/${id}`);
      if (!response.ok) {
        throw new Error('報酬の取得に失敗しました');
      }
      const data = await response.json();
      setReward(data);
    } catch (err) {
      console.error('Failed to fetch reward:', err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <div className="text-center py-8">読み込み中...</div>;
  }

  if (!reward) {
    return <div className="text-center py-8 text-red-600">報酬が見つかりません</div>;
  }

  const boundUpdate = updateReward.bind(null, reward.id);

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">ごほうびを編集</h1>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      <form action={boundUpdate} className="space-y-4 bg-white p-6 rounded shadow">
        <div className="space-y-2">
          <Label htmlFor="name">名前</Label>
          <Input id="name" name="name" required maxLength={100} defaultValue={reward.name} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">説明（任意）</Label>
          <textarea
            id="description"
            name="description"
            maxLength={500}
            className="w-full border rounded p-2 text-sm"
            rows={3}
            defaultValue={reward.description ?? ''}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="point_cost">コスト（pt）</Label>
          <Input
            id="point_cost"
            name="point_cost"
            type="number"
            min={1}
            required
            defaultValue={reward.point_cost}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit">保存</Button>
          <Link href="/admin/rewards">
            <Button type="button" variant="outline">キャンセル</Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
