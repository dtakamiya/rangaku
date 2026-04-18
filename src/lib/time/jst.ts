const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toJstDate(now: Date): Date {
  return new Date(now.getTime() + JST_OFFSET_MS);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function todayJst(now: Date): string {
  const d = toJstDate(now);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function monthJst(now: Date): string {
  const d = toJstDate(now);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

export function isoWeekJst(now: Date): string {
  const d = toJstDate(now);
  // ISO week: 木曜日ベース
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = thursday.getUTCDay() || 7; // 日=0→7
  thursday.setUTCDate(thursday.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${thursday.getUTCFullYear()}-W${pad2(week)}`;
}

// JST date文字列 "YYYY-MM-DD" の当日Mondayを返す（週の開始日）
export function weekMondayJst(jstDate: string): string {
  const y = Number(jstDate.slice(0, 4));
  const m = Number(jstDate.slice(5, 7)) - 1;
  const d = Number(jstDate.slice(8, 10));
  const date = new Date(Date.UTC(y, m, d));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - (day - 1));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

// JST date文字列 "YYYY-MM-DD" のJST 00:00 を UTC ISO文字列で返す
// "2026-04-18" → "2026-04-17T15:00:00.000Z"
export function jstDayStartUtcIso(jstDate: string): string {
  const y = Number(jstDate.slice(0, 4));
  const m = Number(jstDate.slice(5, 7)) - 1;
  const d = Number(jstDate.slice(8, 10));
  return new Date(Date.UTC(y, m, d) - JST_OFFSET_MS).toISOString();
}
