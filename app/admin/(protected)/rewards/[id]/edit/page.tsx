import { notFound } from 'next/navigation';
import Link from 'next/link';
import { updateReward } from '@/app/actions/rewards';
import { createServiceClient } from '@/src/lib/supabase/service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  params: Promise<{ id: string }>;
}

export default async function EditRewardPage({ params }: Props) {
  const { id } = await params;
  const supabase = createServiceClient();
  const { data: reward } = await supabase
    .from('reward_catalog')
    .select('id, name, description, point_cost')
    .eq('id', id)
    .single();
  if (!reward) notFound();

  const boundUpdate = updateReward.bind(null, reward.id);

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">ごほうびを編集</h1>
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
            className="w-full border rounded p-2"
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
