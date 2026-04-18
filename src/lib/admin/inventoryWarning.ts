export interface Subject {
  id: string;
  name: string;
  order_idx: number;
}

export interface QuestionRow {
  topics: { subjects: { id: string } | null } | null;
}

export function findEmptySubjects(subjects: Subject[], rows: QuestionRow[]): Subject[] {
  const nonEmpty = new Set<string>();
  for (const row of rows) {
    const id = row.topics?.subjects?.id;
    if (id) nonEmpty.add(id);
  }
  return subjects
    .filter((s) => !nonEmpty.has(s.id))
    .slice()
    .sort((a, b) => a.order_idx - b.order_idx);
}
