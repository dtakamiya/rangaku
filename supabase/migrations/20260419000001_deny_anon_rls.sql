-- ======================================
-- RLS: anon/authenticated への明示的な全禁止ポリシー
-- ======================================
-- 本アプリは全 DB アクセスを Server Actions（service_role）経由で行う設計のため、
-- anon（未ログイン）と authenticated（Supabase Auth ログイン済み）からの
-- 直接アクセスは一切許可しない。
-- service_role は RLS をバイパスするため、Server Actions には影響しない。
--
-- 既存マイグレーションでは RLS を enable しつつポリシーを1つも定義していなかったため、
-- deny-by-default として暗黙的に閉じていた。このマイグレーションでは
-- その意図を明示化し、将来誰かが「とりあえず select を開けたい」とポリシーを
-- 追加する際に、セキュリティ判断を意識せざるを得なくする。

do $$
declare
  t text;
  tables text[] := array[
    'profiles',
    'subjects',
    'topics',
    'questions',
    'srs_cards',
    'answer_records',
    'daily_missions',
    'streaks',
    'points_ledger',
    'reward_catalog',
    'redemption_requests',
    'streak_refill_log'
  ];
begin
  foreach t in array tables loop
    -- SELECT を明示的に拒否
    execute format(
      'drop policy if exists %I on %I',
      t || '_deny_anon_select', t
    );
    execute format(
      'create policy %I on %I for select to anon, authenticated using (false)',
      t || '_deny_anon_select', t
    );
    -- INSERT を明示的に拒否
    execute format(
      'drop policy if exists %I on %I',
      t || '_deny_anon_insert', t
    );
    execute format(
      'create policy %I on %I for insert to anon, authenticated with check (false)',
      t || '_deny_anon_insert', t
    );
    -- UPDATE を明示的に拒否
    execute format(
      'drop policy if exists %I on %I',
      t || '_deny_anon_update', t
    );
    execute format(
      'create policy %I on %I for update to anon, authenticated using (false) with check (false)',
      t || '_deny_anon_update', t
    );
    -- DELETE を明示的に拒否
    execute format(
      'drop policy if exists %I on %I',
      t || '_deny_anon_delete', t
    );
    execute format(
      'create policy %I on %I for delete to anon, authenticated using (false)',
      t || '_deny_anon_delete', t
    );
  end loop;
end
$$;

comment on schema public is
  'rangaku: DB mutation は Server Actions 経由（service_role）のみ。 ' ||
  '20260419000001_deny_anon_rls で anon/authenticated を明示的に全禁止。';
