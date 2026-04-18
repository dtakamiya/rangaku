import { describe, it, expect } from 'vitest';
import { buildQueue } from '@/src/lib/daily/buildQueue';

const identityShuffle = <T>(arr: T[]): T[] => arr;

function dueCard(id: string, due_at: string) {
  return { question_id: id, due_at };
}

describe('buildQueue', () => {
  it('due豊富 + 新規豊富 → 70/30 比率で合計target', () => {
    const due = Array.from({ length: 20 }, (_, i) =>
      dueCard(`d${i}`, `2026-04-18T0${i}:00:00Z`),
    );
    const newIds = Array.from({ length: 20 }, (_, i) => `n${i}`);
    const out = buildQueue({ dueCards: due, newQuestionIds: newIds, target: 20, shuffle: identityShuffle });
    expect(out.effectiveTarget).toBe(20);
    expect(out.questionIds).toHaveLength(20);
    const dueTaken = out.questionIds.filter(id => id.startsWith('d')).length;
    const newTaken = out.questionIds.filter(id => id.startsWith('n')).length;
    expect(dueTaken).toBe(14);
    expect(newTaken).toBe(6);
  });

  it('due優先順: 最も古いdueから', () => {
    const due = [
      dueCard('d_old', '2026-04-17T00:00:00Z'),
      dueCard('d_new', '2026-04-18T00:00:00Z'),
    ];
    const out = buildQueue({ dueCards: due, newQuestionIds: [], target: 5, shuffle: identityShuffle });
    expect(out.questionIds).toEqual(['d_old', 'd_new']);
    expect(out.effectiveTarget).toBe(2);
  });

  it('dueが70%枠より少ない → newから補充', () => {
    const due = [dueCard('d0', '2026-04-18T00:00:00Z')];
    const newIds = ['n0', 'n1', 'n2', 'n3'];
    const out = buildQueue({ dueCards: due, newQuestionIds: newIds, target: 5, shuffle: identityShuffle });
    expect(out.effectiveTarget).toBe(5);
    expect(out.questionIds.sort()).toEqual(['d0', 'n0', 'n1', 'n2', 'n3']);
  });

  it('newが30%枠より少ない → dueから補充', () => {
    const due = Array.from({ length: 20 }, (_, i) =>
      dueCard(`d${i}`, `2026-04-18T0${i}:00:00Z`),
    );
    const newIds = ['n0'];
    const out = buildQueue({ dueCards: due, newQuestionIds: newIds, target: 10, shuffle: identityShuffle });
    expect(out.effectiveTarget).toBe(10);
    expect(out.questionIds.filter(id => id === 'n0')).toHaveLength(1);
    expect(out.questionIds.filter(id => id.startsWith('d'))).toHaveLength(9);
  });

  it('合計が target 未満 → effectiveTarget 縮小', () => {
    const due = [dueCard('d0', '2026-04-18T00:00:00Z')];
    const newIds = ['n0', 'n1'];
    const out = buildQueue({ dueCards: due, newQuestionIds: newIds, target: 20, shuffle: identityShuffle });
    expect(out.effectiveTarget).toBe(3);
    expect(out.questionIds.sort()).toEqual(['d0', 'n0', 'n1']);
  });

  it('両方0件 → 空配列, effectiveTarget=0', () => {
    const out = buildQueue({ dueCards: [], newQuestionIds: [], target: 20, shuffle: identityShuffle });
    expect(out.effectiveTarget).toBe(0);
    expect(out.questionIds).toEqual([]);
  });

  it('shuffle注入で順序が制御できる', () => {
    const reverse = <T>(arr: T[]): T[] => [...arr].reverse();
    const due = [
      dueCard('d0', '2026-04-18T00:00:00Z'),
      dueCard('d1', '2026-04-18T01:00:00Z'),
    ];
    const out = buildQueue({ dueCards: due, newQuestionIds: [], target: 2, shuffle: reverse });
    expect(out.questionIds).toEqual(['d1', 'd0']);
  });
});
