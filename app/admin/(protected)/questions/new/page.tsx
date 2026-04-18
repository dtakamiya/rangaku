import { createServiceClient } from '@/src/lib/supabase/service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createQuestion } from '@/app/actions/questions';

type TopicWithSubject = {
  id: string;
  name: string;
  subjects: {
    name: string;
  } | null;
};

export default async function NewQuestionPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string }>;
}) {
  const supabase = createServiceClient();
  const { data: topics } = await supabase
    .from('topics')
    .select('id, name, subjects(name)')
    .order('order_idx');

  const typedTopics = (topics ?? []) as TopicWithSubject[];

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-800 mb-6">問題登録</h1>
      <StatusMessages searchParams={searchParams} />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>新しい問題を登録</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createQuestion} className="space-y-5">
            {/* トピック選択 */}
            <div className="space-y-1.5">
              <Label htmlFor="topic_id">トピック</Label>
              <select
                id="topic_id"
                name="topic_id"
                required
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">-- 選択してください --</option>
                {typedTopics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.subjects?.name ? `${topic.subjects.name} / ` : ''}{topic.name}
                  </option>
                ))}
              </select>
            </div>

            {/* 問題文 */}
            <div className="space-y-1.5">
              <Label htmlFor="stem">問題文</Label>
              <textarea
                id="stem"
                name="stem"
                required
                rows={3}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none resize-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 placeholder:text-muted-foreground"
                placeholder="問題文を入力してください"
              />
            </div>

            {/* 選択肢 */}
            <div className="space-y-2">
              <Label>選択肢（4つ）</Label>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-sm text-slate-500 w-6 shrink-0">{i + 1}.</span>
                  <Input
                    name={`choice_${i}`}
                    required
                    placeholder={`選択肢 ${i + 1}`}
                  />
                </div>
              ))}
            </div>

            {/* 正解インデックス */}
            <div className="space-y-1.5">
              <Label htmlFor="correct_index">正解（0〜3: 選択肢の番号 - 1）</Label>
              <Input
                id="correct_index"
                name="correct_index"
                type="number"
                min={0}
                max={3}
                required
                placeholder="0"
                className="w-24"
              />
              <p className="text-xs text-slate-500">0 = 選択肢1, 1 = 選択肢2, 2 = 選択肢3, 3 = 選択肢4</p>
            </div>

            {/* 難易度 */}
            <div className="space-y-1.5">
              <Label htmlFor="difficulty">難易度（1〜5）</Label>
              <Input
                id="difficulty"
                name="difficulty"
                type="number"
                min={1}
                max={5}
                required
                placeholder="3"
                className="w-24"
              />
            </div>

            {/* 解説 */}
            <div className="space-y-1.5">
              <Label htmlFor="explanation">解説（任意）</Label>
              <textarea
                id="explanation"
                name="explanation"
                rows={3}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none resize-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 placeholder:text-muted-foreground"
                placeholder="解説（省略可）"
              />
            </div>

            <Button type="submit" className="w-full">
              問題を登録する
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

async function StatusMessages({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string }>;
}) {
  const params = await searchParams;

  if (params.created === '1') {
    return (
      <div className="mb-4 rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
        問題を登録しました。
      </div>
    );
  }

  if (params.error) {
    return (
      <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
        {decodeURIComponent(params.error)}
      </div>
    );
  }

  return null;
}
