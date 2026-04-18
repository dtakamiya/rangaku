import 'dotenv/config';
import { describe, it, expect } from 'vitest';
import { createServiceClient } from '@/src/lib/supabase/service';
import { submitAnswer } from '@/app/actions/answer';

describe.skipIf(!process.env.SUPABASE_SERVICE_ROLE_KEY)('submitAnswer integration prerequisites', () => {
  it('environment variables and required tables are available', async () => {
    const supabase = createServiceClient();
    const { error } = await supabase.from('daily_missions').select('id').limit(1);
    expect(error).toBeNull();
    expect(typeof submitAnswer).toBe('function');
  });
});
