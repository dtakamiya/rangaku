import { describe, it, expect } from 'vitest';
import { buildInventoryHeat, type InventoryRow } from '@/src/lib/admin/inventoryHeat';

describe('buildInventoryHeat', () => {
  const rows: InventoryRow[] = [
    { topics: { id: 't1', name: 'T1', order_idx: 1, subjects: { id: 's1', name: 'S1', order_idx: 1 } } },
    { topics: { id: 't1', name: 'T1', order_idx: 1, subjects: { id: 's1', name: 'S1', order_idx: 1 } } },
    { topics: { id: 't2', name: 'T2', order_idx: 2, subjects: { id: 's1', name: 'S1', order_idx: 1 } } },
    { topics: { id: 't3', name: 'T3', order_idx: 1, subjects: { id: 's2', name: 'S2', order_idx: 2 } } },
  ];

  it('counts questions per topic and preserves order', () => {
    const { cells, subjects } = buildInventoryHeat(rows);
    expect(cells.map((c) => [c.subjectId, c.topicId, c.count])).toEqual([
      ['s1','t1',2],
      ['s1','t2',1],
      ['s2','t3',1],
    ]);
    expect(subjects.map((s) => s.id)).toEqual(['s1','s2']);
  });

  it('ignores rows missing subject or topic', () => {
    const bad: InventoryRow[] = [
      { topics: null },
      { topics: { id: 'x', name: 'X', order_idx: 1, subjects: null } },
    ];
    const { cells } = buildInventoryHeat(bad);
    expect(cells).toEqual([]);
  });

  it('returns empty when no rows', () => {
    const { cells, subjects } = buildInventoryHeat([]);
    expect(cells).toEqual([]);
    expect(subjects).toEqual([]);
  });
});
