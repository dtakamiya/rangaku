export interface StreakState {
  current_days: number;
  longest_days: number;
  last_completed_date: string | null;
  freeze_tokens: number;
  last_freeze_grant_month: string | null;
}

export interface EvaluateInput {
  state: StreakState;
  today: string;       // "YYYY-MM-DD"
  thisMonth: string;   // "YYYY-MM"
}

export interface EvaluateOutput {
  state: StreakState;
  freezeConsumed: number;
  grantedFreeze: boolean;
}

const FREEZE_CAP = 2;

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.UTC(
    Number(fromIso.slice(0, 4)),
    Number(fromIso.slice(5, 7)) - 1,
    Number(fromIso.slice(8, 10)),
  );
  const to = Date.UTC(
    Number(toIso.slice(0, 4)),
    Number(toIso.slice(5, 7)) - 1,
    Number(toIso.slice(8, 10)),
  );
  return Math.round((to - from) / 86_400_000);
}

export function evaluateStreak(input: EvaluateInput): EvaluateOutput {
  let next = { ...input.state };
  let grantedFreeze = false;

  if (next.last_freeze_grant_month !== input.thisMonth) {
    const newTokens = Math.min(next.freeze_tokens + 1, FREEZE_CAP);
    next = { ...next, freeze_tokens: newTokens, last_freeze_grant_month: input.thisMonth };
    grantedFreeze = true;
  }

  if (!next.last_completed_date) {
    return { state: next, freezeConsumed: 0, grantedFreeze };
  }

  const diff = daysBetween(next.last_completed_date, input.today);

  if (diff <= 1) {
    return { state: next, freezeConsumed: 0, grantedFreeze };
  }

  const missed = diff - 1;
  if (next.freeze_tokens >= missed) {
    next = { ...next, freeze_tokens: next.freeze_tokens - missed };
    return { state: next, freezeConsumed: missed, grantedFreeze };
  }

  next = { ...next, current_days: 0, freeze_tokens: 0 };
  return { state: next, freezeConsumed: 0, grantedFreeze };
}
