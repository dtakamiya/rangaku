create table if not exists streak_refill_log (
  id uuid primary key default gen_random_uuid(),
  refilled_at timestamptz not null default now(),
  note text
);

create index if not exists streak_refill_log_refilled_at_idx
  on streak_refill_log(refilled_at desc);

alter table streak_refill_log enable row level security;

-- 書き込みは Server Action (service role) からのみ。読取は親アカウント想定だが
-- 単一利用のため明示 policy を設けない（service role は RLS をバイパス）。
