import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const enquiryIds = [
  'e44925c6-aa40-4308-8345-d3ce7da6cc7a',
  'c995431c-09c4-4cb5-b696-c4ecf6c0c495',
  'cfa86857-0654-42db-b649-2fb70ee55c23',
];
const customerIds = [
  '0f802031-852d-4724-937c-5c50fb509ae8',
  '21e8c6be-9d49-4de4-9f26-abe7123dd77d',
];

const eventDelete = await admin.from('enquiry_events').delete().in('enquiry_id', enquiryIds);
const enquiryDelete = await admin.from('enquiries').delete().in('id', enquiryIds);
const customerDelete = await admin.from('customers').delete().in('id', customerIds);

const verify = await admin
  .from('enquiries')
  .select('id,reference')
  .in('id', enquiryIds);

console.log(JSON.stringify({
  deletedEvents: eventDelete.error ? false : true,
  deletedEnquiries: enquiryDelete.error ? false : true,
  deletedCustomers: customerDelete.error ? false : true,
  remaining: (verify.data || []).map((row) => ({ id: row.id, reference: row.reference })),
  errors: {
    events: eventDelete.error?.message || null,
    enquiries: enquiryDelete.error?.message || null,
    customers: customerDelete.error?.message || null,
    verify: verify.error?.message || null,
  },
}));
