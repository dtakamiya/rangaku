export interface CalculatePointsInput {
  difficulty: number;   // 1..5
  streakDays: number;
}

export function calculatePoints({ difficulty, streakDays }: CalculatePointsInput): number {
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
    throw new Error(`difficulty must be integer 1-5, got ${difficulty}`);
  }
  const safeStreak = Math.max(0, streakDays);
  const streakBonus = Math.min(1 + safeStreak / 30, 2.0);
  return Math.round(1 * difficulty * streakBonus);
}
