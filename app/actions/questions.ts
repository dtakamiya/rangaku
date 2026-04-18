'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/src/lib/supabase/server';
import { createServiceClient } from '@/src/lib/supabase/service';
import {
  parseJsonImport,
  topicKey,
  type ImportItem,
} from '@/src/lib/questions/parseImport';

const QuestionSchema = z.object({
  topic_id: z.string().uuid('トピックを選択してください'),
  stem: z.string().min(1, '問題文を入力してください'),
  choice_0: z.string().min(1, '選択肢1を入力してください'),
  choice_1: z.string().min(1, '選択肢2を入力してください'),
  choice_2: z.string().min(1, '選択肢3を入力してください'),
  choice_3: z.string().min(1, '選択肢4を入力してください'),
  correct_index: z.coerce.number().int().min(0).max(3),
  difficulty: z.coerce.number().int().min(1).max(5),
  explanation: z.string().optional(),
});

export async function createQuestion(formData: FormData) {
  const supabaseAuth = await createClient();
  const { data: { user } } = await supabaseAuth.auth.getUser();

  if (!user) {
    redirect('/admin/login');
  }

  const parsed = QuestionSchema.safeParse({
    topic_id: formData.get('topic_id'),
    stem: formData.get('stem'),
    choice_0: formData.get('choice_0'),
    choice_1: formData.get('choice_1'),
    choice_2: formData.get('choice_2'),
    choice_3: formData.get('choice_3'),
    correct_index: formData.get('correct_index'),
    difficulty: formData.get('difficulty'),
    explanation: formData.get('explanation') || undefined,
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const message = firstIssue?.message ?? '入力内容を確認してください';
    redirect('/admin/questions/new?error=' + encodeURIComponent(message));
  }

  const { topic_id, stem, choice_0, choice_1, choice_2, choice_3, correct_index, difficulty, explanation } =
    parsed.data;

  const choices = [choice_0, choice_1, choice_2, choice_3];

  const supabase = createServiceClient();

  const { data: question, error: questionError } = await supabase
    .from('questions')
    .insert({
      topic_id,
      stem,
      choices,
      correct_index,
      difficulty,
      explanation: explanation ?? null,
    })
    .select('id')
    .single();

  if (questionError || !question) {
    redirect('/admin/questions/new?error=' + encodeURIComponent('問題の保存に失敗しました'));
  }

  const { error: srsError } = await supabase
    .from('srs_cards')
    .insert({ question_id: question.id });

  if (srsError) {
    redirect('/admin/questions/new?error=' + encodeURIComponent('SRSカードの作成に失敗しました'));
  }

  revalidatePath('/admin');
  redirect('/admin/questions/new?created=1');
}

export type BulkImportResult = {
  ok: boolean;
  inserted: number;
  errors: { index: number; message: string }[];
};

type TopicLookupRow = {
  id: string;
  name: string;
  subjects: { name: string } | null;
};

export async function bulkImportQuestions(formData: FormData): Promise<BulkImportResult> {
  const supabaseAuth = await createClient();
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) redirect('/admin/login');

  // Compensating delete: if srs_cards INSERT fails after questions INSERT, the inserted
  // questions are removed so the batch is truly all-or-nothing and retry is safe.
  const raw = String(formData.get('payload') ?? '');
  const parsed = parseJsonImport(raw);
  if (!parsed.ok) {
    return { ok: false, inserted: 0, errors: parsed.errors };
  }

  const supabase = createServiceClient();
  const { data: topicsRaw, error: topicsError } = await supabase
    .from('topics')
    .select('id, name, subjects(name)');
  if (topicsError) {
    return {
      ok: false,
      inserted: 0,
      errors: [{ index: -1, message: `トピックの取得に失敗: ${topicsError.message}` }],
    };
  }

  const topicMap = new Map<string, string>();
  for (const t of (topicsRaw ?? []) as TopicLookupRow[]) {
    const subjectName = t.subjects?.name;
    if (!subjectName) continue;
    topicMap.set(topicKey(subjectName, t.name), t.id);
  }

  const resolved: { item: ImportItem; topicId: string }[] = [];
  const errors: { index: number; message: string }[] = [];
  parsed.items.forEach((item, index) => {
    const id = topicMap.get(topicKey(item.subject, item.topic));
    if (!id) {
      errors.push({
        index,
        message: `トピックが見つかりません: ${item.subject} / ${item.topic}`,
      });
      return;
    }
    resolved.push({ item, topicId: id });
  });

  if (errors.length > 0) {
    return { ok: false, inserted: 0, errors };
  }

  const rows = resolved.map(({ item, topicId }) => ({
    topic_id: topicId,
    stem: item.stem,
    choices: item.choices,
    correct_index: item.correct_index,
    difficulty: item.difficulty,
    explanation: item.explanation ?? null,
  }));

  const { data: inserted, error: insertError } = await supabase
    .from('questions')
    .insert(rows)
    .select('id');
  if (insertError || !inserted) {
    return {
      ok: false,
      inserted: 0,
      errors: [{ index: -1, message: `登録に失敗: ${insertError?.message ?? '不明なエラー'}` }],
    };
  }

  const srsRows = inserted.map((q) => ({ question_id: q.id }));
  const { error: srsError } = await supabase.from('srs_cards').insert(srsRows);
  if (srsError) {
    const ids = inserted.map((q) => q.id);
    await supabase.from('questions').delete().in('id', ids);
    return {
      ok: false,
      inserted: 0,
      errors: [{ index: -1, message: `SRSカード作成に失敗しました。再試行してください。` }],
    };
  }

  revalidatePath('/admin');
  return { ok: true, inserted: inserted.length, errors: [] };
}
