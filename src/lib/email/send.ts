import type { EmailTemplate, NotificationStatus } from "@/lib/db/types";
import { env } from "@/lib/env";
import { renderEmail, type MergeValues, type VehicleEmailImage } from "@/lib/email/render";
import { createAdminClient } from "@/lib/supabase/admin";
import { RAG_COMPANY } from "@/lib/company";

export type Attachment = { filename: string; content: Buffer; contentType: string };

export type SendResult = { status: NotificationStatus; error?: string; providerId?: string };
export type DirectSendResult = {
  status: "sent" | "failed";
  provider: Provider;
  providerId?: string;
  error?: string;
};

type Provider = "resend" | "mailpit" | "none";

const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

function provider(): Provider {
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.NODE_ENV !== "production" || process.env.MAILPIT_URL) return "mailpit";
  return "none";
}

function fromAddress() {
  return { email: process.env.EMAIL_FROM ?? "no-reply@raptors.local", name: process.env.EMAIL_FROM_NAME ?? "Raptors Auto Group" };
}

async function deliver(
  to: string | string[],
  subject: string,
  html: string,
  text: string,
  attachments: Attachment[],
  cc: string[] = [],
  bcc: string[] = [],
  headers: Record<string, string> = {},
): Promise<{ provider: Provider; providerId?: string; error?: string }> {
  const via = provider();
  const from = fromAddress();
  const toAddresses = Array.isArray(to) ? to : [to];
  try {
    if (via === "resend") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: `${from.name} <${from.email}>`,
          to: toAddresses,
          ...(cc.length ? { cc } : {}),
          ...(bcc.length ? { bcc } : {}),
          ...(Object.keys(headers).length ? { headers } : {}),
          subject,
          html,
          text,
          attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok) return { provider: via, error: body.message ?? `Resend answered ${res.status}` };
      return { provider: via, providerId: body.id };
    }
    if (via === "mailpit") {
      const res = await fetch(`${MAILPIT_URL}/api/v1/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: { Email: from.email, Name: from.name },
          To: toAddresses.map((email) => ({ Email: email })),
          Cc: cc.map((email) => ({ Email: email })),
          Bcc: bcc.map((email) => ({ Email: email })),
          Headers: Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, [value]])),
          Subject: subject,
          HTML: html,
          Text: text,
          Attachments: attachments.map((a) => ({ Filename: a.filename, Content: a.content.toString("base64"), ContentType: a.contentType })),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ID?: string };
      if (!res.ok) return { provider: via, error: `Mailpit answered ${res.status}` };
      return { provider: via, providerId: body.ID };
    }
    return { provider: "none", error: "No email service is configured. Add RESEND_API_KEY." };
  } catch (e) {
    return { provider: via, error: e instanceof Error ? e.message : "Email could not be sent" };
  }
}

export async function sendDirectCustomerEmail(args: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  cc?: string[];
  bcc?: string[];
  attachments?: Attachment[];
  headers?: Record<string, string>;
}): Promise<DirectSendResult> {
  const result = await deliver(args.to, args.subject, args.html, args.text, args.attachments ?? [], args.cc ?? [], args.bcc ?? [], args.headers ?? {});
  if (result.error) {
    return { status: "failed", provider: result.provider, error: result.error };
  }
  return { status: "sent", provider: result.provider, providerId: result.providerId };
}

export async function customerEmailFooter() {
  const admin = createAdminClient();
  const { data } = await admin.from("public_site_settings").select("legal_name, licence").maybeSingle();
  const name = data?.legal_name?.trim() || "Raptors Auto Group";
  const licence = data?.licence?.trim();
  return `${name}${licence ? ` · Dealer licence ${licence}` : ""} · Business: ${RAG_COMPANY.businessAddress.replace(/\n/g, ", ")} · Correspondence: ${RAG_COMPANY.correspondenceAddress.replace(/\n/g, ", ")} · Your Raptors contact: reply to this email.`;
}

export function customerPaymentDetails() {
  return {
    accountName: RAG_COMPANY.bank.accountName,
    bankName: RAG_COMPANY.bank.name,
    accountNumber: RAG_COMPANY.bank.accountNumber,
    routingNumber: RAG_COMPANY.bank.routingNumber,
    swiftCode: RAG_COMPANY.bank.swiftCode,
    bankAddress: RAG_COMPANY.bank.address,
    zelleEmail: RAG_COMPANY.zelleEmail,
    businessAddress: RAG_COMPANY.businessAddress,
    correspondenceAddress: RAG_COMPANY.correspondenceAddress,
  };
}

/** The latest approved version, or for staff alerts the latest version of any status. */
export async function currentTemplate(key: string, audience: "customer" | "staff"): Promise<EmailTemplate | null> {
  const admin = createAdminClient();
  const approved = await admin
    .from("email_templates")
    .select("*")
    .eq("key", key)
    .eq("status", "approved")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (approved.data) return approved.data;
  if (audience === "customer") return null;
  const latest = await admin.from("email_templates").select("*").eq("key", key).order("version", { ascending: false }).limit(1).maybeSingle();
  return latest.data ?? null;
}

/**
 * Sends one email from a template and records the attempt. Customer email only ever uses
 * CEO-approved wording; without it the attempt is logged as held and nothing is sent.
 */
export async function sendTemplateEmail(args: {
  key: string;
  audience: "customer" | "staff";
  to: string;
  values: MergeValues;
  buttonUrl?: string | null;
  attachments?: Attachment[];
  enquiryId?: string | null;
  quoteId?: string | null;
  orderId?: string | null;
  sentBy?: string | null;
  communicationKey?: string | null;
  vehicleGalleryImages?: VehicleEmailImage[];
  testTemplate?: EmailTemplate;
}): Promise<SendResult> {
  const admin = createAdminClient();
  const template = args.testTemplate ?? (await currentTemplate(args.key, args.audience));
  const log = async (status: NotificationStatus, subject: string, via: Provider, error?: string, providerId?: string) => {
    await admin.from("notification_log").insert({
      template_key: args.key,
      template_version: template?.version ?? null,
      audience: args.audience,
      to_email: args.to,
      subject,
      status,
      provider: via,
      provider_id: providerId ?? null,
      error: error ?? null,
      is_test: Boolean(args.testTemplate),
      enquiry_id: args.enquiryId ?? null,
      quote_id: args.quoteId ?? null,
      order_id: args.orderId ?? null,
      sent_by: args.sentBy ?? null,
    });
  };

  if (!template) {
    const error = "The wording for this email is not approved yet. Approve it in Email templates.";
    await log("held", args.key, "none", error);
    return { status: "held", error };
  }

  const paymentTemplate = new Set(["quotation_sent", "invoice_sent", "payment_received", "paid_in_full"]).has(args.key);
  const rendered = renderEmail(template, args.values, {
    siteUrl: env.siteUrl,
    buttonUrl: args.buttonUrl,
    footer: await customerEmailFooter(),
    vehicleGalleryImages: args.vehicleGalleryImages,
    paymentDetails: paymentTemplate ? customerPaymentDetails() : undefined,
  });
  let communicationId: string | null = null;
  if (
    args.audience === "customer"
    && args.sentBy
    && (args.quoteId || args.orderId || args.enquiryId)
  ) {
    const kind =
      args.key === "quotation_sent"
        ? "quotation"
        : args.key === "invoice_sent"
          ? "invoice"
          : args.key === "payment_received" || args.key === "paid_in_full"
            ? "payment"
            : args.key.includes("acknowledgement") || args.key.includes("received")
              ? "acknowledgement"
              : args.orderId
                ? "order"
                : "other";
    const idempotencyKey = args.communicationKey
      ?? `template:${args.key}:${args.quoteId ?? args.orderId ?? args.enquiryId}`;
    const existing = await admin
      .from("customer_communications")
      .select("id,status,provider_id")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (!existing.error && existing.data?.status === "sent") {
      await log("sent", rendered.subject, existing.data.provider_id ? "resend" : "none", undefined, existing.data.provider_id ?? undefined);
      return { status: "sent", providerId: existing.data.provider_id ?? undefined };
    }
    if (!existing.error && existing.data?.status === "pending") {
      return { status: "held", error: "This customer email is already being sent." };
    }
    if (existing.error?.code !== "PGRST116" && existing.error?.code && existing.error.code !== "PGRST205") {
      await log("failed", rendered.subject, "none", existing.error.message);
      return { status: "failed", error: `The communication could not be checked: ${existing.error.message}` };
    }
    const pending = existing.data
      ? await admin
          .from("customer_communications")
          .update({ status: "pending", error: null, sent_at: null })
          .eq("id", existing.data.id)
          .select("id")
          .single()
      : await admin
          .from("customer_communications")
          .insert({
            kind,
            status: "pending",
            enquiry_id: args.enquiryId ?? null,
            quote_id: args.quoteId ?? null,
            order_id: args.orderId ?? null,
            to_email: args.to,
            subject: rendered.subject,
            text_body: rendered.text,
            html_body: rendered.html,
            provider: "none",
            sent_by: args.sentBy,
            idempotency_key: idempotencyKey,
          })
          .select("id")
          .single();
    if (pending.error || !pending.data) {
      if (pending.error?.code !== "PGRST205") {
        await log("failed", rendered.subject, "none", pending.error?.message);
        return { status: "failed", error: pending.error?.message ?? "The communication could not be recorded." };
      }
    } else {
      communicationId = pending.data.id;
    }
  }
  const result = await deliver(args.to, rendered.subject, rendered.html, rendered.text, args.attachments ?? []);
  if (result.error) {
    await log("failed", rendered.subject, result.provider, result.error);
    if (communicationId) {
      await admin
        .from("customer_communications")
        .update({ status: "failed", provider: result.provider, provider_id: null, error: result.error, sent_at: null })
        .eq("id", communicationId);
    }
    return { status: "failed", error: result.error };
  }
  await log("sent", rendered.subject, result.provider, undefined, result.providerId);
  if (communicationId) {
    await admin
      .from("customer_communications")
      .update({
        status: "sent",
        provider: result.provider,
        provider_id: result.providerId ?? null,
        error: null,
        sent_at: new Date().toISOString(),
      })
      .eq("id", communicationId);
  }
  return { status: "sent", providerId: result.providerId };
}
