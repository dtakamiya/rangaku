import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/src/types/db';

// WARNING: Server Actionsでのみ使用。クライアントに渡さないこと。
export function createServiceClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
