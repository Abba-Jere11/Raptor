"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/ceo/actions";
import { requireStaff } from "@/lib/auth";
import type { Json, OrderOverrideStep, OrderStatus, PaymentKind } from "@/lib/db/types";
import { currentTemplate, sendTemplateEmail } from "@/lib/email/send";
import { formatDate, formatMoney } from "@/lib/format";
import { issuedInvoicePath, issuedReceiptPath, ISSUED_BUCKET, loadInvoiceDocument, loadReceiptDocument } from "@/lib/order-document";
import { LATER_ORDER_STATUSES, OVERRIDE_STEP_LABEL, PAYMENT_KIND_LABEL, wireReady } from "@/lib/orders";
import { renderInvoicePdf } from "@/lib/pdf/InvoicePdf";
import { renderReceiptPdf } from "@/lib/pdf/ReceiptPdf";
import { destinationLabel, parseDollars, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function money(cents: number) {
  return `${formatMoney({ cents, currency: "USD" }, { cents: cents % 100 !== 0 })} USD`;
}

function refresh(orderId: string) {
  revalidatePath(routes.ceo.order(orderId));
  revalidatePath(routes.ceo.orders);
  revalidatePath(routes.ceo.payments);
  revalidatePath(routes.ceo.quotes);
  revalidatePath(routes.ceo.approvals);
}

export async function saveInvoice(orderId: string, invoiceId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const cents = parseDollars(text(form, "deposit") || "0");
  if (cents === null) return { error: "Enter the deposit in dollars, or 0 to pay in full." };
  const due = text(form, "deposit_due");
  if (cents > 0 && due && !DATE.test(due)) return { error: "Enter a deposit due date." };
  const notes = text(form, "notes");
  if (notes.length > 1000) return { error: "Keep the note under 1,000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_invoice", {
    p_id: invoiceId,
    p_deposit_cents: cents,
    p_deposit_due: cents > 0 && due ? due : null,
    p_notes: notes || null,
  });
  if (error) return { error: error.message };
  refresh(orderId);
  return { ok: "Saved. Nothing has been sent." };
}

export async function previewInvoice(orderId: string, invoiceId: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { data: settings } = await supabase.from("site_settings").select("bank_name, account_name, account_number").eq("singleton", true).maybeSingle();
  if (!settings || !wireReady(settings)) {
    return { error: "Fill the bank details in Website content before you preview or send an invoice. Do not invent account numbers." };
  }
  const { error } = await supabase.rpc("preview_invoice", { p_id: invoiceId });
  if (error) return { error: error.message };
  refresh(orderId);
  return { ok: "Preview ready. Check the PDF before you send." };
}

async function deliverInvoice(invoiceId: string, staffId: string): Promise<ActionState> {
  const supabase = await createClient();
  const doc = await loadInvoiceDocument(supabase, invoiceId);
  if (!doc || !doc.invoice.number) return { error: "The invoice could not be loaded." };
  const admin = createAdminClient();
  let pdf: Buffer;
  if (doc.invoice.pdf_path) {
    const { data, error } = await admin.storage.from(ISSUED_BUCKET).download(doc.invoice.pdf_path);
    if (error || !data) return { error: `The stored PDF could not be read: ${error?.message ?? "missing"}` };
    pdf = Buffer.from(await data.arrayBuffer());
  } else {
    pdf = await renderInvoicePdf(doc);
    const path = issuedInvoicePath(invoiceId, doc.invoice.number);
    const upload = await admin.storage.from(ISSUED_BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (upload.error && !/exists/i.test(upload.error.message)) return { error: `The PDF could not be stored: ${upload.error.message}` };
    const { error } = await supabase.rpc("attach_invoice_pdf", { p_id: invoiceId, p_path: path });
    if (error) return { error: error.message };
  }
  const schedule = doc.invoice.deposit_cents === 0
    ? `Pay in full: ${money(doc.invoice.total_cents)}.`
    : `Deposit due${doc.invoice.deposit_due ? ` ${formatDate(doc.invoice.deposit_due)}` : ""}: ${money(doc.invoice.deposit_cents)}. Balance after deposit: ${money(doc.invoice.total_cents - doc.invoice.deposit_cents)}.`;
  const result = await sendTemplateEmail({
    key: "invoice_sent",
    audience: "customer",
    to: doc.invoice.sent_to ?? doc.customer.email,
    values: {
      customer_name: doc.customer.name,
      invoice_number: doc.invoice.number,
      vehicle_title: vehicleTitle(doc.vehicle),
      destination: destinationLabel(doc.destination),
      invoice_total: money(doc.invoice.total_cents),
      payment_ref: doc.invoice.payment_ref ?? "",
      deposit_line: schedule,
    },
    attachments: [{ filename: `${doc.invoice.number}.pdf`, content: pdf, contentType: "application/pdf" }],
    quoteId: doc.order.quote_id,
    orderId: doc.order.id,
    sentBy: staffId,
  });
  if (result.status !== "sent") return { error: `Invoice ${doc.invoice.number} is issued, but the email did not go: ${result.error}. Use Retry email.` };
  return { ok: `Invoice ${doc.invoice.number} sent to ${doc.invoice.sent_to ?? doc.customer.email}.` };
}

export async function sendInvoice(orderId: string, invoiceId: string): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo"]);
  if (!(await currentTemplate("invoice_sent", "customer"))) {
    return { error: "The invoice email wording is not approved yet. The CEO approves it in Email templates before any invoice is sent." };
  }
  const supabase = await createClient();
  const { data: settings } = await supabase.from("site_settings").select("bank_name, account_name, account_number").eq("singleton", true).maybeSingle();
  if (!settings || !wireReady(settings)) {
    return { error: "Fill the bank details in Website content before any invoice is sent. Do not invent account numbers." };
  }
  const { error } = await supabase.rpc("send_invoice", { p_id: invoiceId });
  if (error) return { error: error.message };
  const result = await deliverInvoice(invoiceId, staff.id);
  refresh(orderId);
  return result;
}

export async function retryInvoiceEmail(orderId: string, invoiceId: string): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const result = await deliverInvoice(invoiceId, staff.id);
  refresh(orderId);
  return result;
}

export async function newInvoiceVersion(orderId: string, invoiceId: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("new_invoice_version", { p_id: invoiceId });
  if (error) return { error: error.message };
  refresh(orderId);
  return { ok: "A new invoice draft is ready. The sent invoice is unchanged." };
}

async function deliverReceipt(receiptId: string, staffId: string): Promise<ActionState> {
  const supabase = await createClient();
  const doc = await loadReceiptDocument(supabase, receiptId);
  if (!doc || !doc.receipt.number) return { error: "The receipt could not be loaded." };
  const admin = createAdminClient();
  let pdf: Buffer;
  if (doc.receipt.pdf_path) {
    const { data, error } = await admin.storage.from(ISSUED_BUCKET).download(doc.receipt.pdf_path);
    if (error || !data) return { error: `The stored PDF could not be read: ${error?.message ?? "missing"}` };
    pdf = Buffer.from(await data.arrayBuffer());
  } else {
    pdf = await renderReceiptPdf(doc);
    const path = issuedReceiptPath(receiptId, doc.receipt.number);
    const upload = await admin.storage.from(ISSUED_BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (upload.error && !/exists/i.test(upload.error.message)) return { error: `The PDF could not be stored: ${upload.error.message}` };
    const { error } = await supabase.rpc("attach_receipt_pdf", { p_id: receiptId, p_path: path });
    if (error) return { error: error.message };
  }
  const key = doc.receipt.paid_in_full ? "paid_in_full" : "payment_received";
  const result = await sendTemplateEmail({
    key,
    audience: "customer",
    to: doc.receipt.issued_to ?? doc.customer.email,
    values: {
      customer_name: doc.customer.name,
      receipt_number: doc.receipt.number,
      order_reference: doc.order.reference ?? "",
      payment_ref: doc.order.payment_ref ?? "",
      amount: money(doc.receipt.amount_cents),
      paid_to_date: money(doc.receipt.paid_to_date_cents),
      balance: money(doc.receipt.balance_cents),
      vehicle_title: vehicleTitle(doc.vehicle),
    },
    attachments: [{ filename: `${doc.receipt.number}.pdf`, content: pdf, contentType: "application/pdf" }],
    quoteId: doc.order.quote_id,
    orderId: doc.order.id,
    sentBy: staffId,
  });
  if (result.status !== "sent") {
    return { error: `Receipt ${doc.receipt.number} is issued, but the email did not go: ${result.error}. Use Retry email.` };
  }
  return { ok: `Receipt ${doc.receipt.number} issued.` };
}

export async function recordPayment(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "finance"]);
  const cents = parseDollars(text(form, "amount"));
  if (cents === null || cents <= 0) return { error: "Enter the amount received in dollars." };
  const receivedOn = text(form, "received_on");
  if (!DATE.test(receivedOn)) return { error: "Enter the date the money arrived." };
  const kind = text(form, "kind") as PaymentKind;
  if (!(kind in PAYMENT_KIND_LABEL) || kind === "refund" || kind === "write_off") return { error: "Choose what this payment applies to." };
  const bank = text(form, "bank_reference");
  if (!bank) return { error: "Record the bank reference." };
  if (form.get("funds_cleared") !== "on") {
    return { error: "Tick that you have seen this money arrive in the Raptors bank account." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_payment", {
    p_order_id: orderId,
    p_amount_cents: cents,
    p_received_on: receivedOn,
    p_kind: kind,
    p_bank_reference: bank,
    p_funds_cleared_in_bank: true,
  });
  if (error || !data) return { error: error?.message ?? "The payment could not be recorded." };
  const mailed = await deliverReceipt(data.id, staff.id);
  refresh(orderId);
  if (mailed.error) return { ok: `Payment recorded. ${mailed.error}` };
  return { ok: mailed.ok ?? "Payment recorded." };
}

export async function retryReceiptEmail(orderId: string, receiptId: string): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "finance"]);
  const result = await deliverReceipt(receiptId, staff.id);
  refresh(orderId);
  return result;
}

export async function recordOverride(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const step = text(form, "step") as OrderOverrideStep;
  if (!(step in OVERRIDE_STEP_LABEL)) return { error: "Choose the gated step." };
  const reason = text(form, "reason");
  if (reason.length < 8) return { error: "Record why this step is starting early (at least 8 characters)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_order_override", { p_order_id: orderId, p_step: step, p_reason: reason });
  if (error) return { error: error.message };
  refresh(orderId);
  revalidatePath(routes.ceo.shipments);
  return { ok: `${OVERRIDE_STEP_LABEL[step]} is unlocked. The reason is logged.` };
}

export async function requestMoneyApproval(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "finance"]);
  const type = text(form, "type");
  if (type !== "refund" && type !== "write_off" && type !== "status_override") return { error: "Choose refund, write-off or override." };
  const summary = text(form, "summary");
  if (!summary) return { error: "Write a short summary." };
  const payload: Record<string, string | number> = {};
  if (type === "refund" || type === "write_off") {
    const cents = parseDollars(text(form, "amount"));
    if (cents === null || cents <= 0) return { error: "Enter the amount." };
    payload.amount_cents = cents;
    const paymentId = text(form, "payment_id");
    if (paymentId && UUID.test(paymentId)) payload.payment_id = paymentId;
    const bank = text(form, "bank_reference");
    if (bank) payload.bank_reference = bank;
  } else {
    const step = text(form, "step") as OrderOverrideStep;
    if (!(step in OVERRIDE_STEP_LABEL)) return { error: "Choose the gated step." };
    payload.step = step;
    payload.reason = summary;
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_money_approval", {
    p_type: type,
    p_order_id: orderId,
    p_summary: summary,
    p_payload: payload as Json,
  });
  if (error) return { error: error.message };
  refresh(orderId);
  return { ok: "Sent to the CEO for approval." };
}

export async function approveMoneyApproval(id: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_money_approval", { p_id: id });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.ceo.orders);
  revalidatePath(routes.ceo.payments);
  return { ok: "Approved." };
}

export async function cancelOrder(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const reason = text(form, "reason");
  if (reason.length < 8) return { error: "Record why the order is cancelled." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_order", { p_id: orderId, p_reason: reason });
  if (error) return { error: error.message };
  refresh(orderId);
  return { ok: "Order cancelled. The reservation is released." };
}

export async function setOrderStatus(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const status = text(form, "status") as OrderStatus;
  if (!LATER_ORDER_STATUSES.includes(status)) return { error: "Choose the next order status." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_order_status", { p_id: orderId, p_status: status });
  if (error) return { error: error.message };
  refresh(orderId);
  return { ok: "Order status updated." };
}

