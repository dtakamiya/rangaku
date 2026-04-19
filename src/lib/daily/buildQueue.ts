export interface BuildQueueInput {
  dueCards: { question_id: string; due_at: string }[];
  newQuestionIds: string[];
  target: number;
  shuffle: <T>(arr: T[]) => T[];
  /**
   * due_at が未来（明日以降）の SRS カード。due + 新規で target に満たない場合、
   * due_at 昇順で前倒し補充に使う。設計書 §4.2 の手順3に対応。
   */
  upcomingCards?: { question_id: string; due_at: string }[];
}

export interface BuildQueueOutput {
  questionIds: string[];
  effectiveTarget: number;
}

export function buildQueue(input: BuildQueueInput): BuildQueueOutput {
  const { dueCards, newQuestionIds, target, shuffle, upcomingCards = [] } = input;

  const dueSorted = [...dueCards].sort((a, b) => a.due_at.localeCompare(b.due_at));
  const dueIds = dueSorted.map((c) => c.question_id);

  const dueQuota = Math.ceil(target * 0.7);
  const newQuota = target - dueQuota;

  const dueTaken = dueIds.slice(0, dueQuota);
  const newTaken = newQuestionIds.slice(0, newQuota);

  const picked = [...dueTaken, ...newTaken];
  let remaining = target - picked.length;

  if (remaining > 0) {
    const dueExtra = dueIds.slice(dueTaken.length, dueTaken.length + remaining);
    picked.push(...dueExtra);
    remaining = target - picked.length;
  }

  if (remaining > 0) {
    const newExtra = newQuestionIds.slice(newTaken.length, newTaken.length + remaining);
    picked.push(...newExtra);
    remaining = target - picked.length;
  }

  if (remaining > 0 && upcomingCards.length > 0) {
    const upcomingSorted = [...upcomingCards].sort((a, b) => a.due_at.localeCompare(b.due_at));
    const seen = new Set(picked);
    for (const card of upcomingSorted) {
      if (seen.has(card.question_id)) continue;
      picked.push(card.question_id);
      seen.add(card.question_id);
      if (picked.length >= target) break;
    }
  }

  const effectiveTarget = picked.length;
  const questionIds = effectiveTarget > 0 ? shuffle(picked) : [];

  return { questionIds, effectiveTarget };
}
