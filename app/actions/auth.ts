'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient } from '@/src/lib/supabase/server';
import { verifyPin } from '@/src/lib/auth/pin';
import { createChildSession, clearChildSession } from '@/src/lib/auth/session';
import {
  getAttempt,
  setAttempt,
  resetAttempt,
  isLocked,
  recordFailure,
  MAX_ATTEMPTS,
  LOCK_DURATION_MS,
} from '@/src/lib/auth/pinLock';

const PinSchema = z.object({ pin: z.string().regex(/^\d{4,6}$/) });
// Single-family deployment: one fixed key. Multi-profile support would key by profile id.
const LOCK_KEY = 'child:default';
const LOCK_DURATION_MIN = Math.round(LOCK_DURATION_MS / 60000);

export async function loginWithPin(formData: FormData): Promise<{ error?: string }> {
  const now = Date.now();
  const current = getAttempt(LOCK_KEY);
  const lockState = isLocked({ current, now });
  if (lockState.isLocked) {
    const minutes = Math.ceil(lockState.remainingMs / 60000);
    return { error: `ロック中だよ。あと約${minutes}分待ってね` };
  }

  const parsed = PinSchema.safeParse({ pin: formData.get('pin') });
  if (!parsed.success) return { error: 'PINは4〜6桁の数字です' };

  const supabase = createServiceClient();
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, pin_hash')
    .limit(1);

  // Profile absence is not a lockable event; missing profile means misconfiguration,
  // not a guessing attempt. Intentionally does NOT call recordFailure.
  if (error || !profiles || profiles.length === 0) {
    return { error: 'プロファイルが登録されていません' };
  }

  const profile = profiles[0]!;
  const ok = await verifyPin(parsed.data.pin, profile.pin_hash);
  if (!ok) {
    const fresh = getAttempt(LOCK_KEY);
    const next = recordFailure({ current: fresh, now });
    setAttempt(LOCK_KEY, next);
    if (next.lockedUntil !== null) {
      return { error: `PINを${MAX_ATTEMPTS}回間違えたから${LOCK_DURATION_MIN}分ロックするね` };
    }
    return { error: `PINが違います（あと${MAX_ATTEMPTS - next.count}回）` };
  }

  resetAttempt(LOCK_KEY);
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
