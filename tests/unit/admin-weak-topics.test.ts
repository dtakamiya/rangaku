import { describe, it, expect } from 'vitest';
import { extractWeakTopics, type AnswerRow } from '@/src/lib/admin/weakTopics';

describe('extractWeakTopics', () => {
  const row = (topicId: string, topicName: string, subjectName: string, correct: boolean): AnswerRow => ({
    is_correct: correct,
    questions: { topics: { id: topicId, name: topicName, subjects: { name: subjectName } } },
  });

  it('returns empty when no rows', () => {
    expect(extractWeakTopics([], 3, 5)).toEqual([]);
  });

  it('filters topics with fewer than minTotal answers', () => {
    const rows: AnswerRow[] = [
      row('t1','T1','S1',false),
      row('t1','T1','S1',false),
      row('t2','T2','S1',false),
      row('t2','T2','S1',false),
      row('t2','T2','S1',false),
    ];
    const result = extractWeakTopics(rows, 3, 5);
    expect(result.map((r) => r.topicId)).toEqual(['t2']);
  });

  it('sorts ascending by accuracy then caps to limit', () => {
    const rows: AnswerRow[] = [
      row('a','A','S',false), row('a','A','S',false), row('a','A','S',true),   // 33%
      row('b','B','S',false), row('b','B','S',true), row('b','B','S',true),   // 67%
      row('c','C','S',true), row('c','C','S',true), row('c','C','S',true),    // 100%
    ];
    const result = extractWeakTopics(rows, 3, 2);
    expect(result.map((r) => r.topicId)).toEqual(['a','b']);
    expect(result[0]!.rate).toBeCloseTo(1 / 3);
  });

  it('ignores rows without topic information', () => {
    const rows: AnswerRow[] = [
      { is_correct: false, questions: null },
      { is_correct: true, questions: { topics: null } },
      row('t','T','S',false),
      row('t','T','S',false),
      row('t','T','S',false),
    ];
    const result = extractWeakTopics(rows, 3, 5);
    expect(result).toHaveLength(1);
  });
});
