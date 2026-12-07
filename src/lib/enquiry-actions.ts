"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { sendTemplateEmail } from "@/lib/email/send";
import type { VehicleEmailImage } from "@/lib/email/render";
import { botReason, parseEnquiry, rateKey } from "@/lib/enquiries";
import { env, serviceRoleKey } from "@/lib/env";
import { ENQUIRY_KIND_LABEL, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { formatMoney } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";

export type EnquiryState = { error?: string; field?: string; reference?: string | null; done?: boolean };

const PREFERRED_WORDS = { email: "email", whatsapp: "WhatsApp", phone: "phone" } as const;

export async function submitEnquiry(_prev: EnquiryState, form: FormData): Promise<EnquiryState> {
  const bot = botReason(form, Date.now());
  if (bot) {
    if (bot === "honeypot") return { error: "We could not verify this submission. Please use the form normally and try again." };
    if (bot === "too-fast") return { error: "Please take a moment to complete the form, then send it again.", field: "name" };
    if (bot === "stale") return { error: "This form has expired. Reload the page and try again." };
    return { error: "The form could not be started. Reload the page and try again." };
  }
  const parsed = parseEnquiry(form);
  if ("error" in parsed) return { error: parsed.error, field: parsed.field };
  const input = parsed.data;

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  const key = await rateKey(ip, process.env.RATE_LIMIT_SALT ?? serviceRoleKey().slice(-24));

  const admin = createAdminClient();
  let data: Array<{ enquiry_id: string; reference: string }> | null;
  let error: { code?: string; message?: string } | null;
  try {
    const args = {
      p_name: input.name,
      p_email: input.email,
      p_whatsapp: input.whatsapp,
      p_preferred: input.preferred,
      p_vehicle_id: input.vehicleId,
      p_destination_id: input.destinationId,
      p_destination_other: input.destinationOther,
      p_message: input.message,
      p_rate_key: key,
      p_source_path: input.sourcePath,
    };
    const result = input.sourcingDetails
      ? await admin.rpc("submit_sourcing_enquiry", { ...args, p_details: input.sourcingDetails })
      : await admin.rpc("submit_enquiry", { ...args, p_kind: input.kind, p_subject: input.subject });
    data = result.data as Array<{ enquiry_id: string; reference: string }> | null;
    error = result.error;
  } catch (rpcError) {
    console.error("submit_enquiry RPC failed", rpcError);
    return { error: "We could not save this right now. Please try again, or contact us on WhatsApp." };
  }
  if (error) {
    console.error("submit_enquiry RPC returned an error", { code: error.code, message: error.message, kind: input.kind, sourcePath: input.sourcePath });
    if (error.code === "P0429") return { error: "We have received several messages from you in the last hour. Please try again later." };
    const referenceErrors: Record<string, string> = {
      "The selected make is no longer available.": "sourcing_make",
      "The selected model is no longer available for that make.": "sourcing_model",
      "The selected body style is no longer available.": "sourcing_body_style",
      "The selected condition is no longer available.": "sourcing_condition",
      "The selected destination country is no longer available.": "sourcing_country_id",
      "The selected destination port is no longer available for that country.": "sourcing_port_id",
    };
    if (error.message && referenceErrors[error.message]) {
      return { error: `${error.message} Reload the page and choose again.`, field: referenceErrors[error.message] };
    }
    return { error: "We could not save this right now. Please try again, or contact us on WhatsApp." };
  }
  const row = data?.[0];
  if (!row?.enquiry_id || !row.reference) {
    console.error("submit_enquiry returned no saved enquiry", { data });
    return { error: "We could not verify that your message was saved. Please try again." };
  }

  const { data: saved, error: readbackError } = await admin
    .from("enquiries")
    .select("id, reference")
    .eq("id", row.enquiry_id)
    .maybeSingle();
  if (readbackError || !saved || saved.reference !== row.reference) {
    console.error("submit_enquiry read-back failed", {
      enquiryId: row.enquiry_id,
      returnedReference: row.reference,
      savedReference: saved?.reference,
      readbackError,
    });
    return { error: "We could not verify that your message was saved. Please try again." };
  }

  // Email is best-effort after the enquiry is stored. Failures must not undo the save.
  after(async () => {
    try {
      const [{ data: vehicle }, { data: enquiry }, { data: ceoStaff }] = await Promise.all([
        input.vehicleId
          ? admin.from("public_vehicles").select("year, make, model, trim, slug, stock_number, price_cents, currency, status").eq("id", input.vehicleId).maybeSingle()
          : Promise.resolve({ data: null }),
        admin.from("enquiries").select("assigned_to, subject").eq("id", row.enquiry_id).maybeSingle(),
        admin.from("staff_users").select("id, email").eq("role", "ceo").eq("status", "active").order("created_at").limit(3),
      ]);
      const title = vehicle ? vehicleTitle(vehicle) : input.subject || "your enquiry";
      let vehicleImageUrl: string | null = null;
      let vehicleGalleryImages: VehicleEmailImage[] = [];
      if (input.vehicleId) {
        try {
          const { loadVehicleEmailImages } = await import("@/lib/media/cover");
          const images = await loadVehicleEmailImages(input.vehicleId, env.siteUrl);
          vehicleImageUrl = images.primary?.url ?? null;
          vehicleGalleryImages = images.additional;
        } catch (coverError) {
          console.error("Vehicle cover lookup failed for enquiry", row.enquiry_id, coverError);
        }
      }
      const values = {
        customer_name: input.name,
        reference: row.reference,
        vehicle_title: title,
        vehicle_reference: vehicle?.stock_number ?? null,
        vehicle_price: vehicle ? formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency }) : null,
        vehicle_status: vehicle?.status ?? null,
        vehicle_url: vehicle ? `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}` : null,
        enquiry_type: ENQUIRY_KIND_LABEL[input.kind].toLowerCase(),
        enquiry_subject: enquiry?.subject ?? input.subject ?? "",
        vehicle_image_url: vehicleImageUrl,
        customer_email: input.email,
        customer_phone: input.whatsapp ?? "",
        enquiry_message: input.message ?? "",
        submitted_at: new Date().toLocaleString(),
      };

      try {
        await sendTemplateEmail({
          key: input.kind === "information" ? "information_request" : "enquiry_received",
          audience: "customer",
          to: input.email,
          values,
          buttonUrl: vehicle ? `${env.siteUrl}${routes.vehicle(vehicle.slug)}` : `${env.siteUrl}${routes.contact}`,
          enquiryId: row.enquiry_id,
          vehicleGalleryImages,
        });
      } catch (emailError) {
        console.error("Customer enquiry email failed", row.enquiry_id, emailError);
      }

      const staffEmails = new Set<string>();
      if (enquiry?.assigned_to) {
        try {
          const { data: owner } = await admin.from("staff_users").select("email").eq("id", enquiry.assigned_to).maybeSingle();
          if (owner?.email) staffEmails.add(owner.email);
        } catch (ownerError) {
          console.error("Enquiry owner lookup failed", row.enquiry_id, ownerError);
        }
      }
      for (const rowStaff of ceoStaff ?? []) {
        if (rowStaff.email) staffEmails.add(rowStaff.email);
      }
      for (const to of staffEmails) {
        try {
          await sendTemplateEmail({
            key: "staff_new_enquiry",
            audience: "staff",
            to,
            values,
            buttonUrl: `${env.siteUrl}${routes.ceo.enquiry(row.enquiry_id)}`,
            enquiryId: row.enquiry_id,
          });
        } catch (emailError) {
          console.error("Staff enquiry email failed", row.enquiry_id, to, emailError);
        }
      }
    } catch (callbackError) {
      console.error("Enquiry notification callback failed", row.enquiry_id, callbackError);
    }
  });

  return { done: true, reference: row.reference };
}
