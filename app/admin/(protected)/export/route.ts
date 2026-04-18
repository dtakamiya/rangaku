import { NextResponse } from 'next/server';
import { createServiceClient } from '@/src/lib/supabase/service';

export const dynamic = 'force-dynamic';

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = typeof value === 'string' ? value : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(','));
  }
  return lines.join('\r\n');
}

type QuestionRow = {
  id: string;
  stem: string;
  choices: unknown;
  correct_index: number;
  difficulty: number;
  explanation: string | null;
  active: boolean;
  created_at: string;
  topic_id: string;
  topics: {
    name: string;
    subjects: { name: string } | null;
  } | null;
};

type AnswerRow = {
  id: string;
  question_id: string;
  selected_index: number;
  is_correct: boolean;
  response_ms: number;
  srs_rating: number | null;
  answered_at: string;
  daily_mission_id: string | null;
};

export async function GET() {
  const supabase = createServiceClient();

  const [{ data: questions, error: qErr }, { data: answers, error: aErr }] = await Promise.all([
    supabase
      .from('questions')
      .select('id, stem, choices, correct_index, difficulty, explanation, active, created_at, topic_id, topics(name, subjects(name))')
      .order('created_at', { ascending: true }),
    supabase
      .from('answer_records')
      .select('id, question_id, selected_index, is_correct, response_ms, srs_rating, answered_at, daily_mission_id')
      .order('answered_at', { ascending: true }),
  ]);

  if (qErr || aErr) {
    return NextResponse.json(
      { error: qErr?.message ?? aErr?.message ?? 'export failed' },
      { status: 500 },
    );
  }

  const questionRows = (questions ?? []) as unknown as QuestionRow[];
  const answerRows = (answers ?? []) as unknown as AnswerRow[];

  const questionsCsv = toCsv(
    [
      'id',
      'subject',
      'topic',
      'stem',
      'choice_0',
      'choice_1',
      'choice_2',
      'choice_3',
      'correct_index',
      'difficulty',
      'explanation',
      'active',
      'created_at',
    ],
    questionRows.map((q) => {
      const choices = Array.isArray(q.choices) ? (q.choices as unknown[]) : [];
      return [
        q.id,
        q.topics?.subjects?.name ?? '',
        q.topics?.name ?? '',
        q.stem,
        choices[0] ?? '',
        choices[1] ?? '',
        choices[2] ?? '',
        choices[3] ?? '',
        q.correct_index,
        q.difficulty,
        q.explanation ?? '',
        q.active ? 'true' : 'false',
        q.created_at,
      ];
    }),
  );

  const answersCsv = toCsv(
    [
      'id',
      'question_id',
      'selected_index',
      'is_correct',
      'response_ms',
      'srs_rating',
      'answered_at',
      'daily_mission_id',
    ],
    answerRows.map((r) => [
      r.id,
      r.question_id,
      r.selected_index,
      r.is_correct ? 'true' : 'false',
      r.response_ms,
      r.srs_rating ?? '',
      r.answered_at,
      r.daily_mission_id ?? '',
    ]),
  );

  // 2セクションを1ファイルに連結（セクションヘッダ付き）
  const body = `# questions\r\n${questionsCsv}\r\n\r\n# answer_records\r\n${answersCsv}\r\n`;

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="rangaku-export-${ts}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
