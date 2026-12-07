import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data, error } = await admin
  .from('enquiries')
  .select('id,reference,subject,message,source_path,customer_id,created_at')
  .in('reference', ['ENQ-2026-0001', 'ENQ-2026-0002', 'ENQ-2026-0003'])
  .order('created_at', { ascending: true });

console.log(JSON.stringify({ rows: data || [], error: error?.message || null }, null, 2));
