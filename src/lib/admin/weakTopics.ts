export interface AnswerRow {
  is_correct: boolean;
  questions: {
    topics: {
      id: string;
      name: string;
      subjects: { name: string } | null;
    } | null;
  } | null;
}

export interface WeakTopic {
  topicId: string;
  topicName: string;
  subjectName: string;
  total: number;
  correct: number;
  rate: number;
}

export function extractWeakTopics(rows: AnswerRow[], minTotal: number, limit: number): WeakTopic[] {
  const stats = new Map<string, WeakTopic>();
  for (const row of rows) {
    const topic = row.questions?.topics;
    if (!topic) continue;
    const prev = stats.get(topic.id) ?? {
      topicId: topic.id,
      topicName: topic.name,
      subjectName: topic.subjects?.name ?? '—',
      total: 0,
      correct: 0,
      rate: 0,
    };
    const next: WeakTopic = {
      ...prev,
      total: prev.total + 1,
      correct: prev.correct + (row.is_correct ? 1 : 0),
    };
    stats.set(topic.id, { ...next, rate: next.correct / next.total });
  }
  return Array.from(stats.values())
    .filter((t) => t.total >= minTotal)
    .sort((a, b) => a.rate - b.rate)
    .slice(0, limit);
}
