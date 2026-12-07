import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const references = ['ENQ-2026-0001', 'ENQ-2026-0002', 'ENQ-2026-0003'];

const { data, error } = await admin
  .from('enquiries')
  .select('reference')
  .in('reference', references);

console.log(JSON.stringify({
  project: new URL(url).host,
  remainingReferences: (data || []).map((row) => row.reference),
  error: error?.message || null,
}));
