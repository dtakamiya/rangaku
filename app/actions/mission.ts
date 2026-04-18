'use server';

import { createServiceClient } from '@/src/lib/supabase/service';
import { getChildSession } from '@/src/lib/auth/session';
import { lazyCheckStreak, type LazyCheckResult } from '@/src/lib/streak/lazyCheck';
import {
  ensureTodayMission,
  getTodayMission,
  type MissionRow,
} from '@/src/lib/daily/getOrCreateMission';
import { pickBonusQuestion, type BonusQuestion } from '@/src/lib/daily/bonusPool';
import { todayJst } from '@/src/lib/time/jst';

export async function evaluateStreakOnAccess(): Promise<LazyCheckResult> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');
  return lazyCheckStreak();
}

export async function fetchTodayMission(): Promise<MissionRow | null> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');
  const supabase = createServiceClient();
  return getTodayMission(supabase, todayJst(new Date()));
}

export async function ensureTodayMissionAction(): Promise<MissionRow | null> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');
  const supabase = createServiceClient();
  return ensureTodayMission(supabase, todayJst(new Date()));
}

export async function fetchBonusQuestion(): Promise<BonusQuestion | null> {
  const session = await getChildSession();
  if (!session) throw new Error('UNAUTHORIZED');
  const supabase = createServiceClient();
  return pickBonusQuestion(supabase);
}
