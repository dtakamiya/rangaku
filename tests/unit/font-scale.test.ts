import { describe, it, expect } from 'vitest';
import {
  FONT_SIZE_DEFAULT,
  FONT_SIZE_OPTIONS,
  fontScaleFor,
  isFontSize,
  labelFor,
} from '@/src/lib/preferences/fontScale';

describe('fontScale', () => {
  it('default is medium', () => {
    expect(FONT_SIZE_DEFAULT).toBe('medium');
  });

  it('medium maps to scale 1', () => {
    expect(fontScaleFor('medium')).toBe(1);
  });

  it('large is larger than medium, xlarge larger than large', () => {
    expect(fontScaleFor('large')).toBeGreaterThan(fontScaleFor('medium'));
    expect(fontScaleFor('xlarge')).toBeGreaterThan(fontScaleFor('large'));
  });

  it('isFontSize validates known values', () => {
    for (const opt of FONT_SIZE_OPTIONS) {
      expect(isFontSize(opt)).toBe(true);
    }
    expect(isFontSize('tiny')).toBe(false);
    expect(isFontSize(null)).toBe(false);
    expect(isFontSize(undefined)).toBe(false);
    expect(isFontSize(123)).toBe(false);
  });

  it('labelFor returns Japanese label for every option', () => {
    expect(labelFor('medium')).toBe('中');
    expect(labelFor('large')).toBe('大');
    expect(labelFor('xlarge')).toBe('特大');
  });
});
