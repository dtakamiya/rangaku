import { describe, it, expect } from 'vitest';
import { STATUS_LABELS, STATUS_VARIANTS, type ReqStatus } from '@/src/lib/rewards/status';

describe('status labels', () => {
  it('3つのstatusに対応するラベルがある', () => {
    expect(STATUS_LABELS.pending).toBe('申請中');
    expect(STATUS_LABELS.approved).toBe('もらったよ');
    expect(STATUS_LABELS.rejected).toBe('もらえなかった');
  });

  it('各statusにbadgeとcardクラスが定義されている', () => {
    const statuses: ReqStatus[] = ['pending', 'approved', 'rejected'];
    for (const s of statuses) {
      expect(STATUS_VARIANTS[s].badge).toBeTruthy();
      expect(STATUS_VARIANTS[s].card).toBeTruthy();
    }
  });

  it('pendingはオレンジ系、approvedは緑系、rejectedはグレー系のトーン', () => {
    expect(STATUS_VARIANTS.pending.badge).toContain('orange');
    expect(STATUS_VARIANTS.approved.badge).toContain('green');
    expect(STATUS_VARIANTS.rejected.badge).toContain('slate');
  });
});
