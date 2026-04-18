-- supabase/seed.sql

-- 5科目
insert into subjects (name, order_idx) values
  ('国語', 1),
  ('算数/数学', 2),
  ('英語', 3),
  ('理科', 4),
  ('社会', 5);

-- 各科目に最低1トピック（あとで親が追加）
insert into topics (subject_id, name, order_idx)
select id, '一般', 1 from subjects;

-- ストリーク初期化（1行のみ）
insert into streaks default values;
