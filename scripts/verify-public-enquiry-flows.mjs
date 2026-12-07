import { chromium } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const baseUrl = 'http://localhost:3000';
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Missing Supabase server credentials');
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken:false } });
const stamp = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const ids = [];
const customerIds = new Set();

async function submitPage(page, path, subject) {
  await page.goto(`${baseUrl}${path}`, { waitUntil: 'networkidle' });
  const form = page.locator('form').filter({ has: page.locator('input[name="kind"][value="enquiry"]') });
  await form.locator('input[name="name"]').fill(`Flow Test ${stamp}`);
  await form.locator('input[name="email"]').fill(`flow-${stamp}@example.com`);
  await form.locator('input[name="subject"]').fill(subject);
  await form.locator('textarea[name="message"]').fill(`Automated ${path} submission ${stamp}`);
  await page.waitForTimeout(3000);
  const submit = form.locator('button[type="submit"]');
  await submit.waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForFunction(() => {
    const form = Array.from(document.querySelectorAll('form')).find((candidate) => candidate.querySelector('input[name="kind"][value="enquiry"]'));
    const button = form?.querySelector('button[type="submit"]');
    return button instanceof HTMLButtonElement && !button.disabled;
  }, undefined, { timeout: 15000 });
  await submit.click();
  await page.getByText(/Your reference is|Your message is with us|Your request is with us/i).first().waitFor({ timeout: 30000 });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    const page = await browser.newPage();

    await submitPage(page, '/#enquiry', `Homepage flow test ${stamp}`);
    await submitPage(page, '/contact', `Contact flow test ${stamp}`);

    const emails = [`flow-${stamp}@example.com`];
    const { data: enquiries, error } = await admin
      .from('enquiries')
      .select('id,reference,kind,subject,message,source_path,customer_id,status,created_at')
      .in('source_path', ['/#enquiry', '/contact'])
      .ilike('subject', `%${stamp}%`)
      .order('created_at', { ascending: false });
    if (error) throw error;

    for (const enquiry of enquiries ?? []) {
      ids.push(enquiry.id);
      if (enquiry.customer_id) customerIds.add(enquiry.customer_id);
      results.push({
        id: enquiry.id,
        reference: enquiry.reference,
        subject: enquiry.subject,
        sourcePath: enquiry.source_path,
        status: enquiry.status,
        messageSaved: enquiry.message?.includes(stamp) ?? false,
      });
    }
  } finally {
    await browser.close();
  }

  console.log(JSON.stringify({ ok: results.length === 2, project: new URL(url).host, submissions: results }, null, 2));

  for (const id of ids) {
    await admin.from('enquiry_events').delete().eq('enquiry_id', id);
    await admin.from('enquiries').delete().eq('id', id);
  }
  for (const customerId of customerIds) {
    await admin.from('customers').delete().eq('id', customerId);
  }
}

await main();
