import { createServiceClient } from '@/src/lib/supabase/service';
import { createClient } from '@/src/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImportClient } from './import-client';
import { TemplateLink } from './template-link';

type TopicWithSubject = {
  id: string;
  name: string;
  subjects: { name: string } | null;
};

export default async function QuestionsImportPage() {
  const supabaseAuth = await createClient();
  const {
    data: { user },
  } = await supabaseAuth.auth.getUser();
  if (!user) redirect('/admin/login');

  const supabase = createServiceClient();
  const { data: topics } = await supabase
    .from('topics')
    .select('id, name, subjects(name)')
    .order('order_idx');

  const typed = (topics ?? []) as TopicWithSubject[];
  const pairs = typed
    .map((t) => ({ subject: t.subjects?.name ?? '—', topic: t.name }))
    .filter((p) => p.subject !== '—');

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-800">問題 一括登録</h1>
        <TemplateLink />
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">JSON 形式でまとめて登録</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm text-slate-600 space-y-1">
            <p>
              LLM等で生成した問題を JSON 配列で貼り付けてください。各要素は以下のフィールドが必要です:
            </p>
            <ul className="list-disc pl-5 text-xs text-slate-600">
              <li>
                <code className="font-mono">subject</code> / <code className="font-mono">topic</code> — 登録済みの科目/トピック名と一致すること
              </li>
              <li>
                <code className="font-mono">stem</code>（問題文） /{' '}
                <code className="font-mono">choices</code>（4要素の文字列配列）
              </li>
              <li>
                <code className="font-mono">correct_index</code>（0-3） /{' '}
                <code className="font-mono">difficulty</code>（1-5）
              </li>
              <li>
                <code className="font-mono">explanation</code> — 任意
              </li>
            </ul>
            <p className="text-xs text-slate-500 pt-1">
              どれか1件でも検証エラーやトピック未一致があれば、全体をロールバックします。
            </p>
          </div>
          <ImportClient />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">登録済みトピック一覧</CardTitle>
        </CardHeader>
        <CardContent>
          {pairs.length === 0 ? (
            <p className="text-sm text-slate-500">トピックが登録されていません。</p>
          ) : (
            <ul className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1 text-sm text-slate-700">
              {pairs.map((p) => (
                <li key={`${p.subject}/${p.topic}`}>
                  <span className="text-slate-500">{p.subject}</span> / {p.topic}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
