-- ======================================
-- 拡張
-- ======================================
create extension if not exists "uuid-ossp";

-- ======================================
-- profiles: 子供プロファイル（MVP: 1行）
-- ======================================
create table profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  pin_hash text not null,
  created_at timestamptz not null default now()
);

-- ======================================
-- subjects: 5科目固定
-- ======================================
create table subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  order_idx int not null
);

create table topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete restrict,
  name text not null,
  order_idx int not null,
  unique (subject_id, name)
);

-- ======================================
-- questions: 4択MCQ
-- ======================================
create table questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references topics(id) on delete restrict,
  stem text not null,
  choices jsonb not null,                       -- string[] (length=4)
  correct_index int not null check (correct_index between 0 and 3),
  difficulty int not null check (difficulty between 1 and 5),
  explanation text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index questions_topic_idx on questions(topic_id) where active = true;

-- ======================================
-- srs_cards: FSRSカード状態
-- ======================================
create table srs_cards (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null unique references questions(id) on delete cascade,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  due_at timestamptz,
  last_review_at timestamptz,
  reps int not null default 0,
  lapses int not null default 0,
  state smallint not null default 0             -- 0=new, 1=learning, 2=review, 3=relearning
);

create index srs_cards_due_idx on srs_cards(due_at);

-- ======================================
-- answer_records: 回答履歴
-- ======================================
create table answer_records (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions(id) on delete restrict,
  selected_index int not null check (selected_index between 0 and 3),
  is_correct boolean not null,
  response_ms int not null,
  srs_rating smallint,                          -- 1..4
  answered_at timestamptz not null default now(),
  daily_mission_id uuid
);

create index answer_records_answered_idx on answer_records(answered_at desc);

-- ======================================
-- daily_missions: 1日1行
-- ======================================
create table daily_missions (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  target_count int not null default 20,
  completed_count int not null default 0,
  completed_at timestamptz
);

-- ======================================
-- streaks: 連続学習日数（MVP: 1行）
-- ======================================
create table streaks (
  id uuid primary key default gen_random_uuid(),
  current_days int not null default 0,
  longest_days int not null default 0,
  last_completed_date date,
  freeze_tokens int not null default 0
);

-- ======================================
-- points_ledger: ポイント台帳（イミュータブル追記）
-- ======================================
create table points_ledger (
  id uuid primary key default gen_random_uuid(),
  delta int not null,
  reason text not null,                         -- 'correct_answer' | 'streak_bonus' | ...
  ref_id uuid,
  created_at timestamptz not null default now()
);

create index points_ledger_created_idx on points_ledger(created_at desc);

create view points_balance as
  select coalesce(sum(delta), 0)::int as balance from points_ledger;

-- ======================================
-- reward_catalog
-- ======================================
create table reward_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  point_cost int not null check (point_cost > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table redemption_requests (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references reward_catalog(id) on delete restrict,
  point_cost_snapshot int not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  parent_note text
);

-- ======================================
-- RLS設定
-- ======================================
-- MVPでは子セッションはService Role経由にし、RLSはすべて有効化するが
-- Server Actionsからはservice roleでアクセスするためRLSを素通り。
-- 親画面もservice role経由でServer Actions化し、クライアント直接SELECTは将来検討。
alter table profiles enable row level security;
alter table subjects enable row level security;
alter table topics enable row level security;
alter table questions enable row level security;
alter table srs_cards enable row level security;
alter table answer_records enable row level security;
alter table daily_missions enable row level security;
alter table streaks enable row level security;
alter table points_ledger enable row level security;
alter table reward_catalog enable row level security;
alter table redemption_requests enable row level security;

-- すべてのテーブルで anon/authenticated は直接読み書き禁止（deny by default）
-- Server Actionsは service_role を使うためRLSをバイパス
