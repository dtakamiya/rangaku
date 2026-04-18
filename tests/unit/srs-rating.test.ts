import { describe, it, expect } from 'vitest';
import { mapAnswerToFsrsRating } from '@/src/lib/srs/rating';

describe('mapAnswerToFsrsRating', () => {
  it('誤答はAgain(1)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: false, responseMs: 3000 })).toBe(1);
  });

  it('正答 15秒超はHard(2)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 20000 })).toBe(2);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 15001 })).toBe(2);
  });

  it('正答 5〜15秒はGood(3)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 5000 })).toBe(3);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 10000 })).toBe(3);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 15000 })).toBe(3);
  });

  it('正答 5秒未満はEasy(4)', () => {
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 4999 })).toBe(4);
    expect(mapAnswerToFsrsRating({ isCorrect: true, responseMs: 100 })).toBe(4);
  });
});
