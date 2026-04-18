-- Phase 3: Add columns for SRS (Spaced Repetition System) tracking
-- daily_missions: 初回固定キューの question_id 列
alter table daily_missions
  add column question_ids jsonb not null default '[]'::jsonb;

-- streaks: 週次ボーナス重複防止 + freeze月次付与の冪等性
alter table streaks
  add column last_weekly_bonus_week text,
  add column last_freeze_grant_month text;
