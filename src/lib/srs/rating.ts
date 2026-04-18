export type FsrsRating = 1 | 2 | 3 | 4; // Again | Hard | Good | Easy

export interface MapAnswerInput {
  isCorrect: boolean;
  responseMs: number;
}

export function mapAnswerToFsrsRating({ isCorrect, responseMs }: MapAnswerInput): FsrsRating {
  if (!isCorrect) return 1;
  if (responseMs > 15000) return 2;
  if (responseMs >= 5000) return 3;
  return 4;
}
