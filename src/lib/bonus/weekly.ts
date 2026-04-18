export interface WeeklyBonusInput {
  completedDatesThisWeek: string[];
  last_weekly_bonus_week: string | null;
  currentWeekKey: string;
}

export interface WeeklyBonusOutput {
  award: boolean;
  nextLastWeek: string | null;
}

export function checkWeeklyBonus(input: WeeklyBonusInput): WeeklyBonusOutput {
  const unique = new Set(input.completedDatesThisWeek);
  const award =
    unique.size === 7 && input.last_weekly_bonus_week !== input.currentWeekKey;
  return {
    award,
    nextLastWeek: award ? input.currentWeekKey : null,
  };
}
