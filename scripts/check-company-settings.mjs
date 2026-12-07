import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const result = await admin
  .from('site_settings')
  .select('legal_name,bank_name,account_name,account_number,routing,swift,bank_address,zelle_email,business_address,correspondence_address')
  .eq('singleton', true)
  .maybeSingle();

console.log(JSON.stringify({
  project: new URL(url).host,
  error: result.error?.message || null,
  row: result.data || null,
}, null, 2));
