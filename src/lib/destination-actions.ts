"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/app/ceo/actions";
import { requireStaff } from "@/lib/auth";
import type { DestinationStatus } from "@/lib/db/types";
import { DESTINATION_STATUS_LABEL, parseDollars } from "@/lib/quotes";
import { validateDestinationReferences } from "@/lib/reference-data";
import { loadActiveReferences } from "@/lib/reference-queries";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { isValidIsoDate } from "@/lib/validation";

function fields(form: FormData): { error: string } | { country: string; port: string; country_manual: boolean; port_manual: boolean; notes: string | null } {
  const country = String(form.get("country") ?? "");
  const port = String(form.get("port") ?? "");
  const notes = String(form.get("notes") ?? "").trim();
  if (Array.from(country.trim()).length < 2 || Array.from(country.trim()).length > 80) return { error: "Enter the country." };
  if (Array.from(port.trim()).length < 2 || Array.from(port.trim()).length > 80) return { error: "Enter the port." };
  if (notes.length > 500) return { error: "Keep notes under 500 characters." };
  return { country, port, country_manual: form.get("country_manual") === "1", port_manual: form.get("port_manual") === "1", notes: notes || null };
}

function refresh(id?: string) {
  revalidatePath(routes.ceo.destinations);
  revalidatePath(routes.admin.destinations);
  revalidatePath(routes.inventory);
  if (id) {
    revalidatePath(routes.ceo.destination(id));
    revalidatePath(routes.admin.destination(id));
  }
}

function friendly(message: string) {
  return /duplicate|unique/i.test(message) ? "That port is already on the list." : message;
}

export async function addDestination(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "administrator"]);
  const parsed = fields(form);
  if ("error" in parsed) return { error: parsed.error };
  const references = await loadActiveReferences(["country", "port"]);
  const referenceError = validateDestinationReferences(references, parsed, undefined, { country: parsed.country_manual, port: parsed.port_manual });
  if (referenceError) return { error: referenceError };
  const requested = String(form.get("status") ?? "confirm_each_time") as DestinationStatus;
  const status: DestinationStatus = staff.role === "ceo" && requested in DESTINATION_STATUS_LABEL ? requested : "confirm_each_time";
  const supabase = await createClient();
  const { error } = await supabase.from("destinations").insert({ ...parsed, status });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: `${parsed.port}, ${parsed.country} added.` };
}

export async function updateDestination(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "administrator"]);
  const parsed = fields(form);
  if ("error" in parsed) return { error: parsed.error };
  const supabase = await createClient();
  const { data: current, error: currentError } = await supabase.from("destinations").select("country,port").eq("id", id).single();
  if (currentError || !current) return { error: currentError?.message ?? "The destination could not be loaded." };
  const references = await loadActiveReferences(["country", "port"]);
  const referenceError = validateDestinationReferences(references, parsed, current, { country: parsed.country_manual, port: parsed.port_manual });
  if (referenceError) return { error: referenceError };
  const update: {
    country: string;
    port: string;
    country_manual: boolean;
    port_manual: boolean;
    notes: string | null;
    status?: DestinationStatus;
    methods?: string | null;
    transit_range?: string | null;
    documents_note?: string | null;
  } = parsed;
  if (staff.role === "ceo") {
    const status = String(form.get("status") ?? "") as DestinationStatus;
    if (!(status in DESTINATION_STATUS_LABEL)) return { error: "Choose a status." };
    update.status = status;
  }
  if (form.has("methods")) {
    const methods = String(form.get("methods") ?? "").trim();
    if (methods.length > 200) return { error: "Keep shipping methods under 200 characters." };
    update.methods = methods || null;
  }
  if (form.has("transit_range")) {
    const transit = String(form.get("transit_range") ?? "").trim();
    if (transit.length > 120) return { error: "Keep the transit range under 120 characters." };
    update.transit_range = transit || null;
  }
  if (form.has("documents_note")) {
    const documents = String(form.get("documents_note") ?? "").trim();
    if (documents.length > 500) return { error: "Keep the documents note under 500 characters." };
    update.documents_note = documents || null;
  }
  const { error } = await supabase.from("destinations").update(update).eq("id", id);
  if (error) return { error: friendly(error.message) };
  refresh(id);
  return { ok: "Saved." };
}

export async function addDestinationRate(destinationId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "administrator"]);
  const method = String(form.get("method") ?? "").trim();
  const low = parseDollars(String(form.get("low") ?? ""));
  const high = parseDollars(String(form.get("high") ?? ""));
  const validFrom = String(form.get("valid_from") ?? "").trim();
  const validUntil = String(form.get("valid_until") ?? "").trim();
  const transitMin = String(form.get("transit_min_days") ?? "").trim();
  const transitMax = String(form.get("transit_max_days") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  if (method.length < 2 || method.length > 40) return { error: "Enter the shipping method (for example Container or RoRo)." };
  if (low == null) return { error: "Enter the low estimate in US dollars." };
  if (high == null) return { error: "Enter the high estimate in US dollars." };
  if (high < low) return { error: "The high estimate cannot be below the low estimate." };
  if (!isValidIsoDate(validFrom)) return { error: "Enter the date this rate starts." };
  if (validUntil && !isValidIsoDate(validUntil)) return { error: "Enter a valid end date, or leave it blank." };
  if (validUntil && validUntil < validFrom) return { error: "The end date cannot be before the start date." };
  const minDays = transitMin ? Number(transitMin) : null;
  const maxDays = transitMax ? Number(transitMax) : null;
  if (minDays != null && (!Number.isInteger(minDays) || minDays < 0)) return { error: "Transit days must be a whole number." };
  if (maxDays != null && (!Number.isInteger(maxDays) || maxDays < 0)) return { error: "Transit days must be a whole number." };
  if (maxDays != null && minDays == null) return { error: "Enter the shortest transit as well as the longest." };
  if (minDays != null && maxDays != null && maxDays < minDays) return { error: "The longest transit cannot be shorter than the shortest." };
  if (notes.length > 500) return { error: "Keep staff notes under 500 characters." };

  const supabase = await createClient();
  const { error } = await supabase.from("destination_rates").insert({
    destination_id: destinationId,
    method,
    low_cents: low,
    high_cents: high,
    valid_from: validFrom,
    valid_until: validUntil || null,
    transit_min_days: minDays,
    transit_max_days: maxDays,
    notes: notes || null,
  });
  if (error) return { error: error.message };
  refresh(destinationId);
  return { ok: "Rate saved. The website shows it only while the destination is Open and the dates are current." };
}

export async function deleteDestinationRate(id: string, destinationId: string): Promise<ActionState> {
  await requireStaff(["ceo", "administrator"]);
  const supabase = await createClient();
  const { error } = await supabase.from("destination_rates").delete().eq("id", id);
  if (error) return { error: error.message };
  refresh(destinationId);
  return { ok: "Rate removed." };
}

export async function addForwarder(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(["ceo", "administrator"]);
  const name = String(form.get("name") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  if (name.length < 2 || name.length > 120) return { error: "Enter the forwarder's name as Raptors uses it." };
  if (notes.length > 500) return { error: "Keep notes under 500 characters." };
  const supabase = await createClient();
  const { error } = await supabase.from("forwarders").insert({ name, notes: notes || null });
  if (error) return { error: /duplicate|unique/i.test(error.message) ? "That forwarder is already on the list." : error.message };
  revalidatePath(routes.admin.shipments);
  revalidatePath(routes.ceo.shipments);
  revalidatePath(routes.admin.shipmentNew);
  return { ok: `${name} added.` };
}
