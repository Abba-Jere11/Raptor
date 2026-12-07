"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/ceo/actions";
import { requireStaff } from "@/lib/auth";
import type { ShipmentDocumentKind, ShipmentStage } from "@/lib/db/types";
import { routes } from "@/lib/routes";
import { fromDatetimeLocal, SHIPMENT_DOCUMENT_KIND_LABEL, SHIPMENT_STAGE_LABEL } from "@/lib/shipments";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function refresh(id?: string) {
  revalidatePath(routes.admin.shipments);
  revalidatePath(routes.ceo.shipments);
  revalidatePath(routes.admin.today);
  revalidatePath(routes.ceo.home);
  if (id) {
    revalidatePath(routes.admin.shipment(id));
    revalidatePath(routes.ceo.shipment(id));
  }
}

function emptyToNull(value: FormDataEntryValue | null, max: number): { error: string } | string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  if (text.length > max) return { error: `Keep this field under ${max} characters.` };
  return text;
}

export async function createShipment(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "administrator"]);
  const vehicleId = String(form.get("vehicle_id") ?? "").trim();
  if (!vehicleId) return { error: "Choose a vehicle." };
  const destination = emptyToNull(form.get("destination_id"), 80);
  if (destination && typeof destination === "object") return destination;
  const supabase = await createClient();
  const orderId = String(form.get("order_id") ?? "").trim();
  const { data, error } = await supabase
    .from("shipments")
    .insert({
      vehicle_id: vehicleId,
      destination_id: typeof destination === "string" ? destination : null,
      order_id: orderId || null,
    })
    .select("id")
    .single();
  if (error || !data) return { error: error?.message ?? "Could not create the shipment." };
  refresh(data.id);
  redirect(staff.role === "administrator" ? routes.admin.shipment(data.id) : routes.ceo.shipment(data.id));
}

export async function updateShipment(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "administrator"]);
  const stage = String(form.get("stage") ?? "") as ShipmentStage;
  if (!(stage in SHIPMENT_STAGE_LABEL)) return { error: "Choose a stage." };
  const destination = emptyToNull(form.get("destination_id"), 80);
  if (destination && typeof destination === "object") return destination;
  const forwarder = emptyToNull(form.get("forwarder_id"), 80);
  if (forwarder && typeof forwarder === "object") return forwarder;
  const method = emptyToNull(form.get("method"), 40);
  if (method && typeof method === "object") return method;
  const booking = emptyToNull(form.get("booking_reference"), 80);
  if (booking && typeof booking === "object") return booking;
  const bol = emptyToNull(form.get("bill_of_lading"), 80);
  if (bol && typeof bol === "object") return bol;
  const vessel = emptyToNull(form.get("vessel_name"), 80);
  if (vessel && typeof vessel === "object") return vessel;
  const container = emptyToNull(form.get("container_number"), 40);
  if (container && typeof container === "object") return container;
  const itn = emptyToNull(form.get("itn"), 40);
  if (itn && typeof itn === "object") return itn;
  const loading = emptyToNull(form.get("port_of_loading"), 80);
  if (loading && typeof loading === "object") return loading;
  const consignee = emptyToNull(form.get("consignee_name"), 120);
  if (consignee && typeof consignee === "object") return consignee;
  const arrival = emptyToNull(form.get("arrival_range"), 80);
  if (arrival && typeof arrival === "object") return arrival;
  const notes = emptyToNull(form.get("notes"), 2000);
  if (notes && typeof notes === "object") return notes;
  const delayReason = emptyToNull(form.get("delay_reason"), 200);
  if (delayReason && typeof delayReason === "object") return delayReason;
  const cutoff = fromDatetimeLocal(String(form.get("vessel_cutoff_at") ?? ""));
  const delayed = String(form.get("delayed") ?? "") === "on";
  if (form.get("vessel_cutoff_at") && !cutoff) return { error: "Enter a valid vessel cut-off date and time." };
  if (delayed && !delayReason) return { error: "Enter a delay reason." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("shipments")
    .update({
      stage,
      destination_id: typeof destination === "string" ? destination : null,
      forwarder_id: typeof forwarder === "string" ? forwarder : null,
      method: typeof method === "string" ? method : null,
      booking_reference: typeof booking === "string" ? booking : null,
      bill_of_lading: typeof bol === "string" ? bol : null,
      vessel_name: typeof vessel === "string" ? vessel : null,
      container_number: typeof container === "string" ? container : null,
      itn: typeof itn === "string" ? itn : null,
      port_of_loading: typeof loading === "string" ? loading : null,
      consignee_name: typeof consignee === "string" ? consignee : null,
      arrival_range: typeof arrival === "string" ? arrival : null,
      notes: typeof notes === "string" ? notes : null,
      delayed,
      delay_reason: delayed ? (typeof delayReason === "string" ? delayReason : null) : null,
      vessel_cutoff_at: cutoff,
    })
    .eq("id", id);
  if (error) return { error: error.message };
  refresh(id);
  return { ok: "Shipment saved." };
}

export async function toggleChecklistItem(id: string, shipmentId: string, done: boolean): Promise<ActionState> {
  await requireStaff(["ceo", "administrator"]);
  const supabase = await createClient();
  const { error } = await supabase.from("shipment_checklist_items").update({ done }).eq("id", id);
  if (error) return { error: error.message };
  refresh(shipmentId);
  return { ok: done ? "Marked done." : "Marked not done." };
}

export async function addShipmentUpdate(shipmentId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "administrator"]);
  const note = String(form.get("note") ?? "").trim();
  if (note.length < 1 || note.length > 500) return { error: "Write a short operational note (up to 500 characters)." };
  const place = String(form.get("place") ?? "").trim();
  if (place.length > 120) return { error: "Keep the place under 120 characters." };
  const stageRaw = String(form.get("stage") ?? "");
  const stage = stageRaw && stageRaw in SHIPMENT_STAGE_LABEL ? (stageRaw as ShipmentStage) : null;
  const delayed = String(form.get("delayed") ?? "") === "on";
  const delayReason = String(form.get("delay_reason") ?? "").trim();
  if (delayed && !delayReason) return { error: "Enter a delay reason." };
  if (delayReason.length > 200) return { error: "Keep the delay reason under 200 characters." };
  const newRange = String(form.get("new_arrival_range") ?? "").trim();
  if (newRange.length > 80) return { error: "Keep the arrival range under 80 characters." };
  const occurredRaw = String(form.get("occurred_at") ?? "").trim();
  const occurred = fromDatetimeLocal(occurredRaw);
  if (occurredRaw && !occurred) return { error: "Enter a valid update date and time." };

  const supabase = await createClient();
  const { error } = await supabase.from("shipment_updates").insert({
    shipment_id: shipmentId,
    stage,
    place: place || null,
    occurred_at: occurred ?? new Date().toISOString(),
    note,
    delayed,
    delay_reason: delayed ? delayReason : null,
    new_arrival_range: newRange || null,
  });
  if (error) return { error: error.message };
  refresh(shipmentId);
  return { ok: "Operational update recorded. Buyers do not see this yet — the Journey Tracker is Milestone 7B." };
}

export async function uploadShipmentDocument(shipmentId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "administrator"]);
  const label = String(form.get("label") ?? "").trim();
  const kind = String(form.get("kind") ?? "other") as ShipmentDocumentKind;
  if (label.length < 1 || label.length > 120) return { error: "Enter a document label." };
  if (!(kind in SHIPMENT_DOCUMENT_KIND_LABEL)) return { error: "Choose a document type." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a PDF or image to upload." };
  if (file.size > 10 * 1024 * 1024) return { error: "Keep files under 10 MB." };
  const mime = file.type;
  if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime)) {
    return { error: "Upload a PDF, JPEG, PNG or WebP file." };
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "document";
  const path = `${shipmentId}/${crypto.randomUUID()}-${safeName}`;
  const admin = createAdminClient();
  const uploaded = await admin.storage.from("shipment-documents").upload(path, file, { contentType: mime, upsert: false });
  if (uploaded.error) return { error: uploaded.error.message };
  const supabase = await createClient();
  const { error } = await supabase.from("shipment_documents").insert({
    shipment_id: shipmentId,
    kind,
    label,
    storage_path: path,
    mime_type: mime,
    byte_size: file.size,
    uploaded_by: staff.id,
  });
  if (error) {
    await admin.storage.from("shipment-documents").remove([path]);
    return { error: error.message };
  }
  refresh(shipmentId);
  return { ok: "Document stored. It is private to staff." };
}

export async function shipmentDocumentUrl(path: string): Promise<{ url?: string; error?: string }> {
  await requireStaff(["ceo", "administrator"]);
  const admin = createAdminClient();
  const signed = await admin.storage.from("shipment-documents").createSignedUrl(path, 60);
  if (signed.error || !signed.data?.signedUrl) return { error: signed.error?.message ?? "Could not open the file." };
  return { url: signed.data.signedUrl };
}
