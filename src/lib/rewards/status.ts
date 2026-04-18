export type ReqStatus = 'pending' | 'approved' | 'rejected';

export const STATUS_LABELS: Record<ReqStatus, string> = {
  pending: '申請中',
  approved: 'もらったよ',
  rejected: 'もらえなかった',
};

export const STATUS_VARIANTS: Record<ReqStatus, { badge: string; card: string }> = {
  pending: {
    badge: 'bg-orange-100 text-orange-700',
    card: 'border-orange-300 bg-orange-50',
  },
  approved: {
    badge: 'bg-green-100 text-green-700',
    card: 'border-green-300 bg-green-50',
  },
  rejected: {
    badge: 'bg-slate-100 text-slate-600',
    card: 'border-slate-300 bg-slate-50',
  },
};
