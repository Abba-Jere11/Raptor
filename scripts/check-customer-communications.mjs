import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const result = await admin.from('customer_communications').select('id').limit(1);

console.log(JSON.stringify({
  project: new URL(url).host,
  tableAvailable: !result.error,
  code: result.error?.code || null,
  message: result.error?.message || null,
}));
