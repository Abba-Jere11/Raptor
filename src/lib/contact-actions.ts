"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { HONEYPOT_FIELD, STARTED_FIELD, rateKey } from "@/lib/enquiries";
import { serviceRoleKey } from "@/lib/env";
import { sendTemplateEmail } from "@/lib/email/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEmailAddress } from "@/lib/validation";

export type ContactState = { error?: string; field?: string; reference?: string | null; done?: boolean };

export async function submitContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  if (String(form.get(HONEYPOT_FIELD) ?? "").trim()) return { done: true, reference: null };

  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const phone = String(form.get("phone") ?? "").trim().slice(0, 40);
  const preferred = String(form.get("preferred") ?? "email");
  const subject = String(form.get("subject") ?? "").trim().slice(0, 200);
  const message = String(form.get("message") ?? "").trim().slice(0, 2000);
  const sourcePath = String(form.get("source_path") ?? "/contact").slice(0, 300);

  if (name.length < 2) return { error: "Enter your name.", field: "name" };
  if (!isEmailAddress(email)) return { error: "Enter an email address we can reply to.", field: "email" };
  if (!/^[0-9+ ()-]{7,40}$/.test(phone) && phone) return { error: "Enter a valid phone or WhatsApp number.", field: "phone" };
  if (!["email", "whatsapp", "phone"].includes(preferred)) return { error: "Choose how we should contact you." };
  if (preferred !== "email" && !phone) return { error: "Add a phone or WhatsApp number, or choose email.", field: "phone" };
  if (subject.length < 2) return { error: "Enter a subject.", field: "subject" };
  if (!message) return { error: "Tell us how we can help.", field: "message" };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  const key = await rateKey(ip, process.env.RATE_LIMIT_SALT ?? serviceRoleKey().slice(-24));
  const admin = createAdminClient();

  const rpc = admin.rpc as unknown as (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  let data: Array<{ message_id: string; reference: string }> | null;
  try {
    const result = await rpc("submit_contact_message", {
      p_name: name,
      p_email: email,
      p_phone: phone || null,
      p_preferred: preferred as "email" | "whatsapp" | "phone",
      p_subject: subject,
      p_message: message,
      p_rate_key: key,
      p_source_path: sourcePath.startsWith("/") ? sourcePath : "/contact",
    });
    data = result.data as Array<{ message_id: string; reference: string }> | null;
    if (result.error) {
      console.error("submit_contact_message RPC failed", { code: result.error.code, message: result.error.message });
      if (result.error.code === "P0429") return { error: "We have received several messages from you in the last hour. Please try again later." };
      return { error: "We could not save your message. Please try again, or contact us on WhatsApp." };
    }
  } catch (error) {
    console.error("submit_contact_message network/configuration failure", error);
    return { error: "We could not save your message. Please try again, or contact us on WhatsApp." };
  }

  const row = data?.[0];
  if (!row?.message_id || !row.reference) {
    console.error("submit_contact_message returned no saved row", { data });
    return { error: "We could not verify that your message was saved. Please try again." };
  }

  after(async () => {
    try {
      await sendTemplateEmail({
        key: "contact_message_received",
        audience: "customer",
        to: email,
        values: { customer_name: name, reference: row.reference, enquiry_subject: subject, preferred_contact: preferred },
        enquiryId: null,
      });
    } catch (error) {
      console.error("Contact customer email failed", row.message_id, error);
    }
  });

  return { done: true, reference: row.reference };
}
