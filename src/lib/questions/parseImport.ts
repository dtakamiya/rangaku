import { z } from 'zod';

export const ImportItemSchema = z.object({
  subject: z.string().min(1),
  topic: z.string().min(1),
  stem: z.string().min(1),
  choices: z.array(z.string().min(1)).length(4),
  correct_index: z.number().int().min(0).max(3),
  difficulty: z.number().int().min(1).max(5),
  explanation: z.string().nullable().optional(),
});

export type ImportItem = z.infer<typeof ImportItemSchema>;

export type ParseError = { index: number; message: string };

export type ParseResult =
  | { ok: true; items: ImportItem[] }
  | { ok: false; errors: ParseError[] };

export function parseJsonImport(text: string): ParseResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, errors: [{ index: -1, message: 'JSONが空です' }] };
  }

  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return { ok: false, errors: [{ index: -1, message: 'JSONとして読み取れません' }] };
  }

  if (!Array.isArray(data)) {
    return {
      ok: false,
      errors: [{ index: -1, message: 'ルート要素は配列（[...]）にしてください' }],
    };
  }

  if (data.length === 0) {
    return { ok: false, errors: [{ index: -1, message: '配列が空です' }] };
  }

  const errors: ParseError[] = [];
  const items: ImportItem[] = [];

  data.forEach((row, index) => {
    const parsed = ImportItemSchema.safeParse(row);
    if (parsed.success) {
      items.push(parsed.data);
      return;
    }
    const message = parsed.error.issues
      .map((iss) => {
        const p = iss.path.join('.');
        return p ? `${p}: ${iss.message}` : iss.message;
      })
      .join(' / ');
    errors.push({ index, message: message || '不正な形式' });
  });

  // All-or-nothing: if any row fails validation, the entire batch is rejected.
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, items };
}

export function topicKey(subject: string, topic: string): string {
  return `${subject.trim()}\u0000${topic.trim()}`;
}
