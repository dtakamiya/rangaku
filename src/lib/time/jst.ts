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
