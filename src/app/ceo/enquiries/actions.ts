"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/ceo/actions";
import { requireStaff } from "@/lib/auth";
import type { EnquiryStatus } from "@/lib/db/types";
import { env } from "@/lib/env";
import { renderManualEmail } from "@/lib/email/render";
import { customerEmailFooter, sendDirectCustomerEmail } from "@/lib/email/send";
import { loadVehicleEmailImages } from "@/lib/media/cover";
import { STATUS_LABEL } from "@/lib/permissions";
import { vehicleTitle } from "@/lib/quotes";
import { formatMoney } from "@/lib/format";
import { ENQUIRY_STATUS_LABEL } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { isEmailAddress } from "@/lib/validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateEnquiry(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const status = String(form.get("status") ?? "") as EnquiryStatus;
  const owner = String(form.get("assigned_to") ?? "");
  if (!(status in ENQUIRY_STATUS_LABEL)) return { error: "Choose a status." };
  if (owner && !UUID.test(owner)) return { error: "Choose an owner." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("enquiries")
    .update({ status, assigned_to: owner || null })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.enquiries);
  revalidatePath(routes.ceo.enquiry(id));
  return { ok: "Saved." };
}

export async function addEnquiryNote(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "sales"]);
  const note = String(form.get("note") ?? "").trim();
  if (!note) return { error: "Write a note first." };
  if (note.length > 2000) return { error: "Keep the note under 2,000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.from("enquiry_events").insert({ enquiry_id: id, kind: "note", note, actor_id: staff.id });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.enquiry(id));
  return { ok: "Note added." };
}

export async function sendManualReply(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "sales"]);
  const recipient = String(form.get("recipient") ?? "").trim().toLowerCase();
  const subject = String(form.get("subject") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  const idempotencyKey = String(form.get("idempotency_key") ?? "").trim();

  if (!isEmailAddress(recipient)) return { error: "Enter a valid recipient email address." };
  if (subject.length < 1 || subject.length > 200) return { error: "Enter a subject of 1 to 200 characters." };
  if (message.length < 1 || message.length > 10000) return { error: "Write a message of 1 to 10,000 characters." };
  if (!idempotencyKey || idempotencyKey.length > 100) return { error: "This send could not be verified. Reload the enquiry and try again." };

  const supabase = await createClient();
  const { data: enquiry } = await supabase.from("enquiries").select("id, customer_id, vehicle_id, subject, reference").eq("id", id).maybeSingle();
  if (!enquiry) return { error: "The enquiry could not be found." };

  const [{ data: customer }, { data: vehicle }] = await Promise.all([
    supabase.from("customers").select("id,name,email").eq("id", enquiry.customer_id).maybeSingle(),
    enquiry.vehicle_id ? supabase.from("vehicles").select("id,slug,stock_number,year,make,model,trim,status,price_cents").eq("id", enquiry.vehicle_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!customer) return { error: "The customer could not be found." };

  const vehicleImages = vehicle ? await loadVehicleEmailImages(vehicle.id, env.siteUrl) : { primary: null, additional: [] };
  const vehicleName = vehicle ? vehicleTitle(vehicle) : null;
  const vehicleUrl = vehicle ? `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}` : null;
  const vehiclePrice = vehicle ? `${formatMoney({ cents: vehicle.price_cents, currency: "USD" }, { cents: vehicle.price_cents % 100 !== 0 })}` : null;
  const vehicleStatus = vehicle ? STATUS_LABEL[vehicle.status] ?? vehicle.status : null;

  const rendered = renderManualEmail({
    customerName: customer.name,
    subject,
    message,
    siteUrl: env.siteUrl,
    vehicleImageUrl: vehicleImages.primary?.url ?? null,
    vehicleGalleryImages: vehicleImages.additional,
    vehicleTitle: vehicleName,
    vehicleReference: vehicle?.stock_number ?? null,
    vehiclePrice,
    vehicleStatus,
    vehicleUrl,
    footer: await customerEmailFooter(),
  });

  const admin = (await import("@/lib/supabase/admin")).createAdminClient();
  const existing = await admin
    .from("customer_communications")
    .select("id,status")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (existing.error?.code === "PGRST205") {
    return { error: "Manual email is unavailable until the customer communication migration is applied." };
  }
  if (existing.error) return { error: `The previous send status could not be checked: ${existing.error.message}` };
  if (existing.data?.status === "sent") return { ok: "This email was already sent." };
  if (existing.data?.status === "pending") return { error: "This email is already being sent. Please wait." };

  const pending = existing.data
    ? await admin
        .from("customer_communications")
        .update({
          status: "pending",
          to_email: recipient,
          subject,
          text_body: rendered.text,
          html_body: rendered.html,
          provider: "none",
          provider_id: null,
          error: null,
          sent_by: staff.id,
          sent_at: null,
        })
        .eq("id", existing.data.id)
        .eq("status", "failed")
        .select("id")
        .maybeSingle()
    : await admin
        .from("customer_communications")
        .insert({
          kind: "manual_reply",
          status: "pending",
          enquiry_id: id,
          to_email: recipient,
          subject,
          text_body: rendered.text,
          html_body: rendered.html,
          provider: "none",
          sent_by: staff.id,
          idempotency_key: idempotencyKey,
        })
        .select("id")
        .single();
  if (pending.error || !pending.data) {
    if (pending.error?.code === "PGRST205") return { error: "Manual email is unavailable until the customer communication migration is applied." };
    if (pending.error?.code === "23505") return { error: "This email is already being processed. Check its status before trying again." };
    return { error: pending.error?.message ?? "This email's state changed. Reload the enquiry before trying again." };
  }

  const delivered = await sendDirectCustomerEmail({
    to: recipient,
    subject,
    html: rendered.html,
    text: rendered.text,
  });

  const now = new Date().toISOString();
  const update = await admin
    .from("customer_communications")
    .update(delivered.status === "sent"
      ? { status: "sent", provider: delivered.provider, provider_id: delivered.providerId ?? null, sent_at: now, error: null }
      : { status: "failed", provider: delivered.provider, provider_id: null, error: delivered.error ?? "Email delivery failed", sent_at: null })
    .eq("id", pending.data.id);
  if (update.error) return { error: `The email outcome could not be recorded: ${update.error.message}` };

  if (delivered.status === "sent") {
    await supabase.from("enquiries").update({ first_response_at: now }).eq("id", id).is("first_response_at", null);
  }

  await supabase.rpc("log_event", {
    p_action: delivered.status === "sent" ? "manual_email_sent" : "manual_email_failed",
    p_table: "customer_communications",
    p_row: pending.data.id,
    p_after: {
      enquiry_id: id,
      recipient,
      subject,
      status: delivered.status,
      provider: delivered.provider,
    },
  });

  if (delivered.status === "failed") return { error: `The email was not sent: ${delivered.error ?? "Unknown delivery error"}` };

  revalidatePath(routes.ceo.enquiry(id));
  revalidatePath(routes.ceo.enquiries);
  revalidatePath(routes.ceo.mail);
  return { ok: "Email sent and recorded in the enquiry communication history." };
}

export async function prepareQuote(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const destination = String(form.get("destination_id") ?? "");
  if (destination && !UUID.test(destination)) return { error: "Choose a destination." };
  const vehicle = String(form.get("vehicle_id") ?? "");
  if (form.has("vehicle_id") && !UUID.test(vehicle)) return { error: "Choose an available vehicle." };
  const supabase = await createClient();
  const { data, error } = vehicle
    ? await supabase.rpc("create_sourcing_quote", { p_enquiry_id: id, p_destination_id: destination || null, p_vehicle_id: vehicle })
    : await supabase.rpc("create_quote", { p_enquiry_id: id, p_destination_id: destination || null });
  if (error || !data) return { error: error?.message ?? "The quotation could not be started." };
  revalidatePath(routes.ceo.enquiry(id));
  redirect(routes.ceo.quote(data.id));
}
