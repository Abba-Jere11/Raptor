"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/ceo/actions";
import { requireStaff } from "@/lib/auth";
import type { AcceptanceMethod, QuoteLineKind } from "@/lib/db/types";
import { currentTemplate, sendTemplateEmail } from "@/lib/email/send";
import { env } from "@/lib/env";
import { formatDate, formatMoney } from "@/lib/format";
import { renderQuotationPdf } from "@/lib/pdf/QuotationPdf";
import { ISSUED_BUCKET, issuedPdfPath, loadQuoteDocument } from "@/lib/quote-document";
import { loadVehicleEmailImages } from "@/lib/media/cover";
import { ACCEPTANCE_METHOD_LABEL, EDITABLE_LINE_KINDS, LINE_KIND_LABEL, destinationLabel, parseDollars, parsePercent, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isValidIsoDate } from "@/lib/validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function done(id: string) {
  revalidatePath(routes.ceo.quote(id));
  revalidatePath(routes.ceo.quotes);
}

export async function saveQuote(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const destination = text(form, "destination_id");
  const method = text(form, "shipping_method");
  const validUntil = text(form, "valid_until");
  const notIncluded = text(form, "not_included");
  const note = text(form, "customer_note");
  if (destination && !UUID.test(destination)) return { error: "Choose a destination." };
  if (method && method !== "container" && method !== "roro") return { error: "Choose a shipping method." };
  if (!isValidIsoDate(validUntil)) return { error: "Enter a valid-until date." };
  if (!notIncluded) return { error: "Say what the quotation does not include." };
  if (notIncluded.length > 1000 || note.length > 1000) return { error: "Keep each text under 1,000 characters." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("quotes")
    .update({
      destination_id: destination || null,
      shipping_method: (method || null) as "container" | "roro" | null,
      destination_confirmed_at: form.get("destination_confirmed") ? new Date().toISOString() : null,
      valid_until: validUntil,
      not_included: notIncluded,
      customer_note: note || null,
    })
    .eq("id", id);
  if (error) return { error: error.message };
  done(id);
  return { ok: "Saved. Nothing has been sent." };
}

function parseLine(form: FormData): {
  kind: QuoteLineKind;
  label: string;
  amount_cents: number;
  quantity: number;
  unit_price_cents: number;
  discount_percent_basis_points: number | null;
} | string {
  const kind = text(form, "kind") as QuoteLineKind;
  if (!EDITABLE_LINE_KINDS.includes(kind)) return "Choose a line type.";
  const label = text(form, "label") || LINE_KIND_LABEL[kind];
  if (label.length > 120) return "Keep the description under 120 characters.";
  if (kind === "discount") {
    const discountMode = text(form, "discount_mode") || "fixed";
    if (discountMode !== "fixed" && discountMode !== "percentage") return "Choose a fixed or percentage discount.";
    if (discountMode === "percentage") {
      const basisPoints = parsePercent(text(form, "discount_percentage"));
      if (basisPoints === null) return "Enter a discount percentage from 0.01% to 100%.";
      return {
        kind,
        label,
        amount_cents: 0,
        quantity: 1,
        unit_price_cents: 0,
        discount_percent_basis_points: basisPoints,
      };
    }
    const cents = parseDollars(text(form, "amount"));
    if (cents === null) return "Enter a fixed discount in dollars, for example 1,250.";
    return {
      kind,
      label,
      amount_cents: cents,
      quantity: 1,
      unit_price_cents: cents,
      discount_percent_basis_points: null,
    };
  }

  const rawQuantity = text(form, "quantity");
  if (!/^\d{1,5}$/.test(rawQuantity)) return "Enter a quantity from 1 to 10,000.";
  const quantity = Number(rawQuantity);
  if (quantity < 1 || quantity > 10_000) return "Enter a quantity from 1 to 10,000.";
  const unitPriceCents = parseDollars(text(form, "unit_price"));
  if (unitPriceCents === null) return "Enter a unit price in dollars, for example 1,250.";
  const total = BigInt(quantity) * BigInt(unitPriceCents);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) return "The line total exceeds the supported USD amount.";
  return {
    kind,
    label,
    amount_cents: Number(total),
    quantity,
    unit_price_cents: unitPriceCents,
    discount_percent_basis_points: null,
  };
}

export async function addLine(quoteId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const line = parseLine(form);
  if (typeof line === "string") return { error: line };
  const supabase = await createClient();
  const { error } = await supabase.from("quote_lines").insert({ ...line, quote_id: quoteId, position: Number(form.get("position") ?? 0) || 0 });
  if (error) return { error: error.message };
  done(quoteId);
  return { ok: "Line added." };
}

export async function updateLine(quoteId: string, lineId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const line = parseLine(form);
  if (typeof line === "string") return { error: line };
  const supabase = await createClient();
  const { error } = await supabase.from("quote_lines").update(line).eq("id", lineId).eq("quote_id", quoteId);
  if (error) return { error: error.message };
  done(quoteId);
  return { ok: "Saved." };
}

export async function removeLine(quoteId: string, lineId: string): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const supabase = await createClient();
  const { error } = await supabase.from("quote_lines").delete().eq("id", lineId).eq("quote_id", quoteId);
  if (error) return { error: error.message };
  done(quoteId);
  return { ok: "Removed." };
}

function parseLocal(form: FormData): { label: string; estimate_cents: number | null; note: string | null } | string {
  const label = text(form, "label");
  if (!label || label.length > 120) return "Describe the charge in under 120 characters.";
  const raw = text(form, "estimate");
  const cents = raw ? parseDollars(raw) : null;
  if (raw && cents === null) return "Enter the estimate in dollars, or leave it empty.";
  const note = text(form, "note");
  if (note.length > 300) return "Keep the note under 300 characters.";
  return { label, estimate_cents: cents, note: note || null };
}

export async function addLocalCharge(quoteId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const charge = parseLocal(form);
  if (typeof charge === "string") return { error: charge };
  const supabase = await createClient();
  const { error } = await supabase
    .from("quote_local_charges")
    .insert({ ...charge, quote_id: quoteId, position: Number(form.get("position") ?? 0) || 0 });
  if (error) return { error: error.message };
  done(quoteId);
  return { ok: "Charge added." };
}

export async function updateLocalCharge(quoteId: string, chargeId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const charge = parseLocal(form);
  if (typeof charge === "string") return { error: charge };
  const supabase = await createClient();
  const { error } = await supabase.from("quote_local_charges").update(charge).eq("id", chargeId).eq("quote_id", quoteId);
  if (error) return { error: error.message };
  done(quoteId);
  return { ok: "Saved." };
}

export async function removeLocalCharge(quoteId: string, chargeId: string): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const supabase = await createClient();
  const { error } = await supabase.from("quote_local_charges").delete().eq("id", chargeId).eq("quote_id", quoteId);
  if (error) return { error: error.message };
  done(quoteId);
  return { ok: "Removed." };
}

export async function previewQuote(id: string): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("preview_quote", { p_id: id });
  if (error) return { error: error.message };
  done(id);
  return { ok: "Preview ready. Check the PDF and the email below before you send." };
}

/** Stores the issued PDF (once) and emails it. Safe to run again after a failure. */
async function deliverQuote(id: string, staffId: string): Promise<ActionState> {
  const supabase = await createClient();
  const doc = await loadQuoteDocument(supabase, id);
  if (!doc || !doc.quote.number) return { error: "The quotation could not be loaded." };
  const admin = createAdminClient();
  let pdf: Buffer;
  if (doc.quote.pdf_path) {
    const { data, error } = await admin.storage.from(ISSUED_BUCKET).download(doc.quote.pdf_path);
    if (error || !data) return { error: `The stored PDF could not be read: ${error?.message ?? "missing"}` };
    pdf = Buffer.from(await data.arrayBuffer());
  } else {
    pdf = await renderQuotationPdf(doc);
    const path = issuedPdfPath(id, doc.quote.number);
    const upload = await admin.storage.from(ISSUED_BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (upload.error && !/exists/i.test(upload.error.message)) return { error: `The PDF could not be stored: ${upload.error.message}` };
    const { error } = await supabase.rpc("attach_quote_pdf", { p_id: id, p_path: path });
    if (error) return { error: error.message };
  }
  const vehicleImages = await loadVehicleEmailImages(doc.vehicle.id, env.siteUrl);
  const result = await sendTemplateEmail({
    key: "quotation_sent",
    audience: "customer",
    to: doc.quote.sent_to ?? doc.customer.email,
    values: {
      customer_name: doc.customer.name,
      quotation_number: doc.quote.number,
      vehicle_title: vehicleTitle(doc.vehicle),
      quotation_total: `${formatMoney({ cents: doc.totals.totalCents, currency: "USD" })}`,
      quotation_valid_until: formatDate(doc.quote.valid_until),
      destination_port: destinationLabel(doc.destination),
      vehicle_image_url: vehicleImages.primary?.url ?? null,
    },
    vehicleGalleryImages: vehicleImages.additional,
    attachments: [{ filename: `${doc.quote.number}.pdf`, content: pdf, contentType: "application/pdf" }],
    enquiryId: doc.quote.enquiry_id,
    quoteId: id,
    sentBy: staffId,
  });
  if (result.status !== "sent") return { error: `Quotation ${doc.quote.number} is issued, but the email did not go: ${result.error}. Use Retry email.` };
  if (doc.quote.enquiry_id) {
    await supabase
      .from("enquiries")
      .update({ first_response_at: new Date().toISOString() })
      .eq("id", doc.quote.enquiry_id)
      .is("first_response_at", null);
  }
  return { ok: `Quotation ${doc.quote.number} sent to ${doc.quote.sent_to ?? doc.customer.email}.` };
}

export async function sendQuote(id: string): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "sales"]);
  if (!(await currentTemplate("quotation_sent", "customer"))) {
    return { error: "The quotation email wording is not approved yet. The CEO approves it in Email templates before any quotation is sent." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_quote", { p_id: id });
  if (error) return { error: error.message };
  const result = await deliverQuote(id, staff.id);
  done(id);
  return result;
}

export async function retryQuoteEmail(id: string): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "sales"]);
  const result = await deliverQuote(id, staff.id);
  done(id);
  return result;
}

export async function recordAcceptance(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const method = text(form, "method") as AcceptanceMethod;
  const on = text(form, "accepted_on");
  if (!(method in ACCEPTANCE_METHOD_LABEL)) return { error: "Choose how the customer accepted." };
  if (!isValidIsoDate(on)) return { error: "Enter the date the customer accepted." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_quote_acceptance", { p_id: id, p_method: method, p_accepted_on: on, p_note: text(form, "note") || null });
  if (error) return { error: error.message };
  const { data: order } = await supabase.from("orders").select("id, reference, customer_id, vehicle_id").eq("quote_id", id).maybeSingle();
  done(id);
  if (order) {
    revalidatePath(routes.ceo.orders);
    redirect(routes.ceo.order(order.id));
  }
  return { ok: "Acceptance recorded. Open Orders to prepare the invoice." };
}

export async function recordDeclined(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const reason = text(form, "reason");
  if (!reason) return { error: "Record the reason the customer gave." };
  if (reason.length > 1000) return { error: "Keep the reason within 1,000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_quote_declined", { p_id: id, p_reason: reason });
  if (error) return { error: error.message };
  done(id);
  return { ok: "Recorded as declined." };
}

export async function newQuoteVersion(id: string): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("new_quote_version", { p_id: id });
  if (error || !data) return { error: error?.message ?? "A new version could not be started." };
  done(id);
  redirect(routes.ceo.quote(data.id));
}

export async function requestDiscount(id: string): Promise<ActionState> {
  await requireStaff(["ceo", "sales"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_quote_discount", { p_quote_id: id });
  if (error) return { error: error.message };
  done(id);
  revalidatePath(routes.ceo.approvals);
  return { ok: "Discount sent to the CEO for approval." };
}

export async function approveQuoteDiscount(approvalId: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_quote_discount", { p_id: approvalId });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.ceo.quotes);
  return { ok: "Discount approved." };
}
