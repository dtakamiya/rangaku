// Usage: npx tsx --env-file=.env.local scripts/create-child.ts "たろう" 1234
import { createServiceClient } from '@/src/lib/supabase/service';
import { hashPin } from '@/src/lib/auth/pin';

async function main() {
  const [name, pin] = process.argv.slice(2);
  if (!name || !pin) {
    console.error('Usage: tsx scripts/create-child.ts <name> <pin>');
    process.exit(1);
  }
  if (!/^\d{4,6}$/.test(pin)) {
    console.error('PIN must be 4-6 digits');
    process.exit(1);
  }

  const supabase = createServiceClient();

  // idempotency: check if profile with this name already exists
  const { data: existing } = await supabase
    .from('profiles')
    .select('id, display_name')
    .eq('display_name', name)
    .limit(1)
    .single();

  if (existing) {
    console.log(`Profile already exists: ${existing.id} (${existing.display_name})`);
    return;
  }

  const pin_hash = await hashPin(pin);
  const { data, error } = await supabase
    .from('profiles')
    .insert({ display_name: name, pin_hash })
    .select()
    .single();

  if (error) throw error;
  console.log(`Created profile: ${data.id} (${data.display_name})`);
}

main().catch(err => { console.error(err); process.exit(1); });
