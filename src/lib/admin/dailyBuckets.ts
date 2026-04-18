const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface DailyBucket {
  date: string;
  answered: number;
  correct: number;
}

export interface AnswerRow {
  answered_at: string;
  is_correct: boolean;
}

function jstDateString(epochMs: number): string {
  const d = new Date(epochMs + JST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildDailyBuckets(rows: AnswerRow[], nowMs: number, days: number): DailyBucket[] {
  const map = new Map<string, DailyBucket>();
  for (let i = days - 1; i >= 0; i--) {
    const key = jstDateString(nowMs - i * MS_PER_DAY);
    map.set(key, { date: key, answered: 0, correct: 0 });
  }
  for (const row of rows) {
    const key = jstDateString(new Date(row.answered_at).getTime());
    const bucket = map.get(key);
    if (!bucket) continue;
    map.set(key, {
      ...bucket,
      answered: bucket.answered + 1,
      correct: bucket.correct + (row.is_correct ? 1 : 0),
    });
  }
  return Array.from(map.values());
}
