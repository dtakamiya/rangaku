import { describe, it, expect } from 'vitest';
import { csvEscape, toCsv } from '@/src/lib/admin/csv';

describe('csvEscape', () => {
  it('returns empty for null/undefined', () => {
    expect(csvEscape(null)).toBe('');
    expect(csvEscape(undefined)).toBe('');
  });
  it('passes plain strings through', () => {
    expect(csvEscape('hello')).toBe('hello');
  });
  it('quotes and escapes double quotes', () => {
    expect(csvEscape('a"b')).toBe('"a""b"');
  });
  it('quotes strings with commas and newlines', () => {
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('a\nb')).toBe('"a\nb"');
    expect(csvEscape('a\r\nb')).toBe('"a\r\nb"');
  });
  it('serializes non-strings', () => {
    expect(csvEscape(42)).toBe('42');
    expect(csvEscape(true)).toBe('true');
  });
});

describe('toCsv', () => {
  it('joins with CRLF and includes header', () => {
    const csv = toCsv(['a','b'], [[1,2],[3,'x,y']]);
    expect(csv).toBe('a,b\r\n1,2\r\n3,"x,y"');
  });
});
