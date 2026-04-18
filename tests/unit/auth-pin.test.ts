import { describe, it, expect } from 'vitest';
import { hashPin, verifyPin } from '@/src/lib/auth/pin';

describe('PIN hashing', () => {
  it('hashしたPINは元と異なる', async () => {
    const hash = await hashPin('1234');
    expect(hash).not.toBe('1234');
    expect(hash.length).toBeGreaterThan(20);
  });

  it('正しいPINで検証が通る', async () => {
    const hash = await hashPin('1234');
    expect(await verifyPin('1234', hash)).toBe(true);
  });

  it('異なるPINは失敗', async () => {
    const hash = await hashPin('1234');
    expect(await verifyPin('9999', hash)).toBe(false);
  });
});
