import { describe, it, expect } from 'vitest';
import { findEmptySubjects } from '@/src/lib/admin/inventoryWarning';

type Subject = { id: string; name: string; order_idx: number };
type QuestionRow = { topics: { subjects: { id: string } | null } | null };

describe('findEmptySubjects', () => {
  const subjects: Subject[] = [
    { id: 's1', name: '国語', order_idx: 1 },
    { id: 's2', name: '算数', order_idx: 2 },
    { id: 's3', name: '英語', order_idx: 3 },
  ];

  it('returns all subjects when no questions exist', () => {
    const result = findEmptySubjects(subjects, []);
    expect(result.map((s) => s.id)).toEqual(['s1','s2','s3']);
  });

  it('returns subjects with zero active questions', () => {
    const rows: QuestionRow[] = [
      { topics: { subjects: { id: 's1' } } },
      { topics: { subjects: { id: 's2' } } },
    ];
    const result = findEmptySubjects(subjects, rows);
    expect(result.map((s) => s.id)).toEqual(['s3']);
  });

  it('preserves order_idx sort', () => {
    const shuffled: Subject[] = [
      { id: 's3', name: '英語', order_idx: 3 },
      { id: 's1', name: '国語', order_idx: 1 },
      { id: 's2', name: '算数', order_idx: 2 },
    ];
    const result = findEmptySubjects(shuffled, []);
    expect(result.map((s) => s.order_idx)).toEqual([1, 2, 3]);
  });

  it('ignores rows with null topic or null subject', () => {
    const rows: QuestionRow[] = [
      { topics: null },
      { topics: { subjects: null } },
    ];
    const result = findEmptySubjects(subjects, rows);
    expect(result.map((s) => s.id)).toEqual(['s1','s2','s3']);
  });
});
