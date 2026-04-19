import { describe, it, expect } from 'vitest';
import { isMuted, serializeMuted, SOUND_STORAGE_KEY } from '@/src/lib/preferences/sound';

describe('sound preference', () => {
  it('storage key is namespaced', () => {
    expect(SOUND_STORAGE_KEY).toMatch(/^rangaku:/);
  });

  it('isMuted treats "1" and "true" as muted', () => {
    expect(isMuted('1')).toBe(true);
    expect(isMuted('true')).toBe(true);
  });

  it('isMuted treats other values (including null) as not muted', () => {
    expect(isMuted(null)).toBe(false);
    expect(isMuted('0')).toBe(false);
    expect(isMuted('false')).toBe(false);
    expect(isMuted('')).toBe(false);
  });

  it('serializeMuted round-trips via isMuted', () => {
    expect(isMuted(serializeMuted(true))).toBe(true);
    expect(isMuted(serializeMuted(false))).toBe(false);
  });
});
