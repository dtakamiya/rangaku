# Rangaku - 子供向け継続学習アプリ

iPad向けPWA。Next.js + Supabase + Vercel。

## セットアップ

1. `npm install`
2. Supabaseクラウドプロジェクト作成（https://supabase.com/dashboard）
3. `supabase login && supabase link --project-ref <ref>`
4. `cp .env.local.example .env.local` して Project URL + anon key + service_role key + project ref を埋める
5. `supabase db push`（マイグレーション適用）
6. Supabase Dashboard SQL Editor で `supabase/seed.sql` を実行
7. `npx tsx --env-file=.env.local scripts/create-child.ts "子の名前" 1234`（PIN登録）
8. Supabase Dashboard → Authentication → 親ユーザー追加
9. `npm run dev` → http://localhost:3000

## よく使うコマンド

- `npm run dev` — 開発サーバー起動
- `npm test` — ユニットテスト
- `npm run test:e2e` — E2Eテスト
- `npm run typecheck` — 型チェック
- `supabase db push` — 新しいマイグレーションをクラウドDBに反映
- `supabase gen types typescript --linked > src/types/db.ts` — DB型再生成

## ルート構成

- `/login` — 子PIN入力
- `/` — 子ホーム
- `/play` — 問題出題
- `/admin/login` — 親ログイン
- `/admin` — 親ダッシュボード
- `/admin/questions/new` — 問題登録

## 次のフェーズ

現在はPhase 1+2（Foundation + First Milestone）のみ。
次プラン: SRSキュー構築、デイリーミッション、ストリーク、報酬カタログ、親ダッシュボードの可視化。
設計書: `docs/superpowers/specs/2026-04-18-kids-learning-app-design.md`
