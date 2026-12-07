"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { sendTemplateEmail } from "@/lib/email/send";
import { botReason, HONEYPOT_FIELD, STARTED_FIELD, rateKey } from "@/lib/enquiries";
import { serviceRoleKey } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEmailAddress } from "@/lib/validation";

export type VehicleRequestState = { error?: string; field?: string; reference?: string | null; done?: boolean };

export type VehicleRequestInput = {
  name: string;
  email: string;
  phone: string | null;
  preferred: "email" | "whatsapp" | "phone";
  make: string;
  model: string;
  condition: string;
  yearRange: string;
  steering: string;
  options: string;
  country: string;
  port: string;
  budgetCents: number | null;
  timing: string;
  message: string;
};

export async function submitVehicleRequest(input: VehicleRequestInput, sourcePath = "/prototype/site/request-a-vehicle"): Promise<VehicleRequestState> {
  if (!input.name.trim() || input.name.trim().length < 2) return { error: "Enter your name.", field: "name" };
  if (!isEmailAddress(input.email)) return { error: "Enter a valid email address.", field: "email" };
  if (!input.make.trim() || !input.model.trim()) return { error: "Tell us the make and model you are looking for.", field: "model" };
  if (!(["email", "whatsapp", "phone"] as const).includes(input.preferred)) return { error: "Choose a valid contact preference." };
  if (input.preferred !== "email" && !input.phone?.trim()) return { error: "Add a phone or WhatsApp number.", field: "phone" };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  const key = await rateKey(ip, process.env.RATE_LIMIT_SALT ?? serviceRoleKey().slice(-24));
  const admin = createAdminClient();
  const rpc = admin.rpc as unknown as (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  let data: Array<{ request_id: string; reference: string }> | null;
  try {
    const result = await rpc("submit_vehicle_request", {
      p_name: input.name.trim(),
      p_email: input.email.trim().toLowerCase(),
      p_phone: input.phone?.trim() || null,
      p_preferred: input.preferred,
      p_make: input.make.trim(),
      p_model: input.model.trim(),
      p_condition: input.condition.trim() || null,
      p_year_range: input.yearRange.trim() || null,
      p_steering: input.steering.trim() || null,
      p_options: input.options.trim() || null,
      p_country: input.country.trim() || null,
      p_port: input.port.trim() || null,
      p_budget_cents: input.budgetCents,
      p_timing: input.timing.trim() || null,
      p_message: input.message.trim() || null,
      p_rate_key: key,
      p_source_path: sourcePath,
    });
    data = result.data as Array<{ request_id: string; reference: string }> | null;
    if (result.error) {
      console.error("submit_vehicle_request RPC failed", { code: result.error.code, message: result.error.message });
      if (result.error.code === "P0429") return { error: "We have received several requests from you in the last hour. Please try again later." };
      return { error: "We could not save your vehicle request. Please try again, or contact us on WhatsApp." };
    }
  } catch (error) {
    console.error("submit_vehicle_request network/configuration failure", error);
    return { error: "We could not save your vehicle request. Please try again, or contact us on WhatsApp." };
  }

  const row = data?.[0];
  if (!row?.request_id || !row.reference) {
    console.error("submit_vehicle_request returned no saved row", { data });
    return { error: "We could not verify that your request was saved. Please try again." };
  }

  after(async () => {
    try {
      await sendTemplateEmail({
        key: "vehicle_request_received",
        audience: "customer",
        to: input.email,
        values: {
          customer_name: input.name,
          reference: row.reference,
          vehicle_title: `${input.make} ${input.model}`,
          preferred_contact: input.preferred,
          enquiry_subject: `Vehicle request: ${input.make} ${input.model}`,
        },
      });
    } catch (error) {
      console.error("Vehicle request customer email failed", row.request_id, error);
    }
  });

  return { done: true, reference: row.reference };
}
