import { FSRS, generatorParameters, createEmptyCard, State, type Card, type Grade } from 'ts-fsrs';

const fsrs = new FSRS(generatorParameters({ enable_fuzz: false }));

export interface NextCardInput {
  current: {
    stability: number;
    difficulty: number;
    due_at: string | null;
    last_review_at: string | null;
    reps: number;
    lapses: number;
    state: number;
  };
  rating: 1 | 2 | 3 | 4;
  now: Date;
}

export interface NextCardOutput {
  stability: number;
  difficulty: number;
  due_at: string;
  last_review_at: string;
  reps: number;
  lapses: number;
  state: number;
}

function toFsrsCard(input: NextCardInput['current'], now: Date): Card {
  if (input.state === 0) {
    return createEmptyCard(now);
  }
  const base: Card = {
    due: input.due_at ? new Date(input.due_at) : now,
    stability: input.stability,
    difficulty: input.difficulty,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: input.reps,
    lapses: input.lapses,
    state: input.state as State,
  };
  if (input.last_review_at) {
    return { ...base, last_review: new Date(input.last_review_at) };
  }
  return base;
}

export function scheduleNext(input: NextCardInput): NextCardOutput {
  const card = toFsrsCard(input.current, input.now);
  const scheduling = fsrs.next(card, input.now, input.rating as Grade);
  const next = scheduling.card;

  return {
    stability: next.stability,
    difficulty: next.difficulty,
    due_at: next.due.toISOString(),
    last_review_at: (next.last_review ?? input.now).toISOString(),
    reps: next.reps,
    lapses: next.lapses,
    state: next.state as number,
  };
}
