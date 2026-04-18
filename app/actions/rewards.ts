'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient } from '@/src/lib/supabase/server';

const RewardSchema = z.object({
  name: z.string().min(1, '報酬名を入力してください').max(100),
  description: z.string().max(500).optional().default(''),
  point_cost: z.coerce.number().int().min(1, 'ポイント数は1以上である必要があります'),
});

async function requireParent() {
  const supabaseAuth = await createClient();
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) {
    redirect('/admin/login');
  }
}

export async function createReward(formData: FormData) {
  await requireParent();

  const parsed = RewardSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    point_cost: formData.get('point_cost'),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const message = firstIssue?.message ?? '入力内容を確認してください';
    redirect('/admin/rewards/new?error=' + encodeURIComponent(message));
  }

  const supabase = createServiceClient();
  const { error } = await supabase.from('reward_catalog').insert({
    name: parsed.data.name,
    description: parsed.data.description || null,
    point_cost: parsed.data.point_cost,
  });

  if (error) {
    redirect('/admin/rewards/new?error=' + encodeURIComponent('報酬の作成に失敗しました'));
  }

  revalidatePath('/admin/rewards');
  redirect('/admin/rewards?created=1');
}

export async function updateReward(id: string, formData: FormData) {
  await requireParent();

  const parsed = RewardSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    point_cost: formData.get('point_cost'),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const message = firstIssue?.message ?? '入力内容を確認してください';
    redirect(`/admin/rewards/${id}/edit?error=` + encodeURIComponent(message));
  }

  const supabase = createServiceClient();
  const { error } = await supabase
    .from('reward_catalog')
    .update({
      name: parsed.data.name,
      description: parsed.data.description || null,
      point_cost: parsed.data.point_cost,
    })
    .eq('id', id);

  if (error) {
    redirect(`/admin/rewards/${id}/edit?error=` + encodeURIComponent('報酬の更新に失敗しました'));
  }

  revalidatePath('/admin/rewards');
  redirect('/admin/rewards?updated=1');
}

export async function setRewardActive(id: string, active: boolean) {
  await requireParent();

  const supabase = createServiceClient();
  const { error } = await supabase
    .from('reward_catalog')
    .update({ active })
    .eq('id', id);

  if (error) {
    throw new Error('報酬のステータス更新に失敗しました');
  }

  revalidatePath('/admin/rewards');
  revalidatePath('/rewards');
}

export async function deleteReward(id: string) {
  await requireParent();

  const supabase = createServiceClient();
  const { error } = await supabase.from('reward_catalog').delete().eq('id', id);

  if (error) {
    redirect(`/admin/rewards?error=` + encodeURIComponent('報酬の削除に失敗しました'));
  }

  revalidatePath('/admin/rewards');
  redirect('/admin/rewards?deleted=1');
}
