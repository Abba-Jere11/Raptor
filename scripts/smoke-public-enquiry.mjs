import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.log(JSON.stringify({ ok: false, error: "missing server credentials" }));
  process.exit(1);
}

const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const stamp = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const email = `scope-smoke-${stamp}@example.com`;
let enquiryId = null;
let customerId = null;

try {
  const result = await admin.rpc("submit_enquiry", {
    p_kind: "enquiry",
    p_name: "Scope Smoke Test",
    p_email: email,
    p_whatsapp: null,
    p_preferred: "email",
    p_vehicle_id: null,
    p_destination_id: null,
    p_destination_other: null,
    p_message: "Automated scoped enquiry smoke test",
    p_rate_key: `scope:${stamp}`,
    p_source_path: "/#enquiry",
    p_subject: "Scoped smoke test",
  });

  if (result.error) {
    console.log(JSON.stringify({
      ok: false,
      project: new URL(url).host,
      rpcError: { code: result.error.code, message: result.error.message },
    }));
    process.exitCode = 1;
  } else {
    const row = Array.isArray(result.data) ? result.data[0] : result.data;
    if (!row?.enquiry_id || !row.reference) {
      console.log(JSON.stringify({ ok: false, project: new URL(url).host, error: "RPC returned no saved row" }));
      process.exitCode = 1;
    } else {
      enquiryId = row.enquiry_id;
      const verified = await admin
        .from("enquiries")
        .select("id, reference, customer_id, subject, message, source_path, status")
        .eq("id", enquiryId)
        .maybeSingle();

      if (verified.error || !verified.data || verified.data.reference !== row.reference) {
        console.log(JSON.stringify({
          ok: false,
          project: new URL(url).host,
          error: "saved row readback failed",
          rpcReference: row.reference,
          readbackError: verified.error?.message ?? null,
        }));
        process.exitCode = 1;
      } else {
        customerId = verified.data.customer_id;
        console.log(JSON.stringify({
          ok: true,
          project: new URL(url).host,
          reference: verified.data.reference,
          subject: verified.data.subject,
          messageSaved: verified.data.message === "Automated scoped enquiry smoke test",
          sourcePath: verified.data.source_path,
          status: verified.data.status,
        }));
      }
    }
  }
} catch (error) {
  console.log(JSON.stringify({
    ok: false,
    project: new URL(url).host,
    error: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  if (enquiryId) {
    await admin.from("enquiry_events").delete().eq("enquiry_id", enquiryId);
    await admin.from("enquiries").delete().eq("id", enquiryId);
  }
  if (customerId) {
    await admin.from("customers").delete().eq("id", customerId);
  }
}
