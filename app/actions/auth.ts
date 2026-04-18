'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient } from '@/src/lib/supabase/server';
import { verifyPin } from '@/src/lib/auth/pin';
import { createChildSession, clearChildSession } from '@/src/lib/auth/session';

const PinSchema = z.object({ pin: z.string().regex(/^\d{4,6}$/) });

export async function loginWithPin(formData: FormData): Promise<{ error?: string }> {
  const parsed = PinSchema.safeParse({ pin: formData.get('pin') });
  if (!parsed.success) return { error: 'PINは4〜6桁の数字です' };

  const supabase = createServiceClient();
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, pin_hash')
    .limit(1);

  if (error || !profiles || profiles.length === 0) {
    return { error: 'プロファイルが登録されていません' };
  }

  const profile = profiles[0]!;
  const ok = await verifyPin(parsed.data.pin, profile.pin_hash);
  if (!ok) return { error: 'PINが違います' };

  await createChildSession(profile.id);
  redirect('/');
}

export async function logoutChild() {
  await clearChildSession();
  redirect('/login');
}

const LoginParentSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function loginParent(formData: FormData) {
  const parsed = LoginParentSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    redirect('/admin/login?error=' + encodeURIComponent('メールアドレスまたはパスワードが不正です'));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    redirect('/admin/login?error=' + encodeURIComponent('メールアドレスまたはパスワードが違います'));
  }

  redirect('/admin');
}

export async function logoutParent() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/admin/login');
}
