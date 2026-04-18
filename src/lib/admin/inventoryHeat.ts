export interface InventoryRow {
  topics: {
    id: string;
    name: string;
    order_idx: number;
    subjects: { id: string; name: string; order_idx: number } | null;
  } | null;
}

export interface HeatCell {
  subjectId: string;
  subjectName: string;
  subjectOrder: number;
  topicId: string;
  topicName: string;
  topicOrder: number;
  count: number;
}

export interface SubjectRef {
  id: string;
  name: string;
  order: number;
}

export function buildInventoryHeat(rows: InventoryRow[]): {
  cells: HeatCell[];
  subjects: SubjectRef[];
} {
  const cellMap = new Map<string, HeatCell>();
  for (const row of rows) {
    const t = row.topics;
    const s = t?.subjects;
    if (!t || !s) continue;
    const key = `${s.id}:${t.id}`;
    const prev = cellMap.get(key) ?? {
      subjectId: s.id,
      subjectName: s.name,
      subjectOrder: s.order_idx,
      topicId: t.id,
      topicName: t.name,
      topicOrder: t.order_idx,
      count: 0,
    };
    cellMap.set(key, { ...prev, count: prev.count + 1 });
  }
  const cells = Array.from(cellMap.values()).sort((a, b) => {
    if (a.subjectOrder !== b.subjectOrder) return a.subjectOrder - b.subjectOrder;
    return a.topicOrder - b.topicOrder;
  });
  const subjects: SubjectRef[] = [];
  const seen = new Set<string>();
  for (const c of cells) {
    if (seen.has(c.subjectId)) continue;
    seen.add(c.subjectId);
    subjects.push({ id: c.subjectId, name: c.subjectName, order: c.subjectOrder });
  }
  return { cells, subjects };
}
