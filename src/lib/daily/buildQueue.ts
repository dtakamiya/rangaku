export interface BuildQueueInput {
  dueCards: { question_id: string; due_at: string }[];
  newQuestionIds: string[];
  target: number;
  shuffle: <T>(arr: T[]) => T[];
}

export interface BuildQueueOutput {
  questionIds: string[];
  effectiveTarget: number;
}

export function buildQueue(input: BuildQueueInput): BuildQueueOutput {
  const { dueCards, newQuestionIds, target, shuffle } = input;

  const dueSorted = [...dueCards].sort((a, b) => a.due_at.localeCompare(b.due_at));
  const dueIds = dueSorted.map(c => c.question_id);

  const dueQuota = Math.ceil(target * 0.7);
  const newQuota = target - dueQuota;

  const dueTaken = dueIds.slice(0, dueQuota);
  const newTaken = newQuestionIds.slice(0, newQuota);

  const picked = [...dueTaken, ...newTaken];
  const remaining = target - picked.length;

  if (remaining > 0) {
    const dueExtra = dueIds.slice(dueTaken.length, dueTaken.length + remaining);
    picked.push(...dueExtra);
  }

  const stillRemaining = target - picked.length;
  if (stillRemaining > 0) {
    const newExtra = newQuestionIds.slice(newTaken.length, newTaken.length + stillRemaining);
    picked.push(...newExtra);
  }

  const effectiveTarget = picked.length;
  const questionIds = effectiveTarget > 0 ? shuffle(picked) : [];

  return { questionIds, effectiveTarget };
}
