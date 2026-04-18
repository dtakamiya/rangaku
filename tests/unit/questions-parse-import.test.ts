import { describe, expect, it } from 'vitest';
import { parseJsonImport, topicKey } from '@/src/lib/questions/parseImport';

describe('parseJsonImport', () => {
  const validItem = {
    subject: '国語',
    topic: '漢字',
    stem: '「読書」の読みは？',
    choices: ['どくしょ', 'どくぼ', 'よみかき', 'どくしゅ'],
    correct_index: 0,
    difficulty: 2,
    explanation: '音読み + 音読み',
  };

  it('accepts a valid array of items', () => {
    const res = parseJsonImport(JSON.stringify([validItem]));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.items).toHaveLength(1);
      expect(res.items[0]!.subject).toBe('国語');
    }
  });

  it('accepts explanation as null or missing', () => {
    const withoutExp = { ...validItem };
    delete (withoutExp as Partial<typeof validItem>).explanation;
    const res = parseJsonImport(JSON.stringify([withoutExp, { ...validItem, explanation: null }]));
    expect(res.ok).toBe(true);
  });

  it('rejects empty string', () => {
    const res = parseJsonImport('');
    expect(res.ok).toBe(false);
  });

  it('rejects invalid JSON', () => {
    const res = parseJsonImport('[{');
    expect(res.ok).toBe(false);
  });

  it('rejects non-array root', () => {
    const res = parseJsonImport(JSON.stringify(validItem));
    expect(res.ok).toBe(false);
  });

  it('rejects empty array', () => {
    const res = parseJsonImport('[]');
    expect(res.ok).toBe(false);
  });

  it('reports index for each invalid row', () => {
    const bad = { ...validItem, choices: ['a', 'b'] };
    const res = parseJsonImport(JSON.stringify([validItem, bad, validItem]));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors).toHaveLength(1);
      expect(res.errors[0]!.index).toBe(1);
    }
  });

  it('rejects difficulty out of 1..5', () => {
    const res = parseJsonImport(JSON.stringify([{ ...validItem, difficulty: 0 }]));
    expect(res.ok).toBe(false);
    const res2 = parseJsonImport(JSON.stringify([{ ...validItem, difficulty: 6 }]));
    expect(res2.ok).toBe(false);
  });

  it('rejects choices with empty string', () => {
    const res = parseJsonImport(JSON.stringify([{ ...validItem, choices: ['a', '', 'c', 'd'] }]));
    expect(res.ok).toBe(false);
  });

  it('rejects choices with fewer than 4 items', () => {
    const input = JSON.stringify([{
      subject: '算数', topic: '四則演算',
      stem: 'test', choices: ['a','b','c'], correct_index: 0, difficulty: 1,
    }]);
    const result = parseJsonImport(input);
    expect(result.ok).toBe(false);
  });

  it('rejects correct_index out of range', () => {
    const high = JSON.stringify([{
      subject: '算数', topic: '四則演算',
      stem: 't', choices: ['a','b','c','d'], correct_index: 4, difficulty: 1,
    }]);
    expect(parseJsonImport(high).ok).toBe(false);

    const low = JSON.stringify([{
      subject: '算数', topic: '四則演算',
      stem: 't', choices: ['a','b','c','d'], correct_index: -1, difficulty: 1,
    }]);
    expect(parseJsonImport(low).ok).toBe(false);
  });

  it('rejects choices with more than 4 items', () => {
    const input = JSON.stringify([{
      subject: '算数', topic: '四則演算',
      stem: 't', choices: ['a','b','c','d','e'], correct_index: 0, difficulty: 1,
    }]);
    expect(parseJsonImport(input).ok).toBe(false);
  });

  it('marks invalid row by its array index', () => {
    const input = JSON.stringify([
      { subject: '算数', topic: 'x', stem: 's', choices: ['a','b','c','d'], correct_index: 0, difficulty: 1 },
      { subject: '', topic: '', stem: '', choices: [], correct_index: -1, difficulty: 0 },
    ]);
    const result = parseJsonImport(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]!.index).toBe(1);
    }
  });

  it('topicKey is stable and differentiates similar strings', () => {
    expect(topicKey('算数','a')).toBe(topicKey('算数','a'));
    expect(topicKey('算数','a')).not.toBe(topicKey('算数','ab'));
    expect(topicKey(' 算数 ',' a ')).toBe(topicKey('算数','a'));
  });
});

describe('topicKey', () => {
  it('combines subject + topic with stable separator', () => {
    expect(topicKey('国語', '漢字')).toBe(topicKey('国語', '漢字'));
    expect(topicKey(' 国語 ', ' 漢字 ')).toBe(topicKey('国語', '漢字'));
    expect(topicKey('国語', '漢字')).not.toBe(topicKey('算数', '漢字'));
  });
});
