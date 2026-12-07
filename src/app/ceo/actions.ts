"use server";

import { refresh, revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import type { DashboardNotificationSource, StaffRole } from "@/lib/db/types";
import { isActiveOrder, isUnansweredEnquiry, quoteNeedsAttention, shipmentNeedsAttention } from "@/lib/ceo-dashboard";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string };

const NOTIFICATION_SOURCES: DashboardNotificationSource[] = ["approval", "enquiry", "vehicle_request", "quote", "order", "shipment"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function markDashboardNotificationRead(
  sourceType: DashboardNotificationSource,
  sourceId: string,
): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  if (!NOTIFICATION_SOURCES.includes(sourceType) || !UUID.test(sourceId)) {
    return { error: "This notification could not be verified." };
  }
  if ((sourceType === "approval" && staff.role !== "ceo") ||
      ((sourceType === "enquiry" || sourceType === "vehicle_request") && !["ceo", "sales"].includes(staff.role)) ||
      (sourceType === "order" && !["ceo", "finance"].includes(staff.role))) {
    return { error: "You do not have access to this notification." };
  }

  const supabase = await createClient();
  const now = new Date();
  const soonThrough = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  let actionable = false;

  if (sourceType === "approval") {
    const { data, error } = await supabase.from("approval_requests").select("id").eq("id", sourceId).eq("status", "pending").maybeSingle();
    if (error) return { error: `Could not verify this approval notification: ${error.message}` };
    actionable = Boolean(data);
  } else if (sourceType === "enquiry") {
    const { data, error } = await supabase.from("enquiries").select("kind,subject,status,first_response_at").eq("id", sourceId).maybeSingle();
    if (error) return { error: `Could not verify this enquiry notification: ${error.message}` };
    actionable = Boolean(data && isUnansweredEnquiry(data));
  } else if (sourceType === "vehicle_request") {
    const { data, error } = await supabase.from("vehicle_requests").select("id").eq("id", sourceId).eq("status", "new").maybeSingle();
    if (error) return { error: `Could not verify this vehicle request notification: ${error.message}` };
    actionable = Boolean(data);
  } else if (sourceType === "quote") {
    const { data, error } = await supabase.from("quotes").select("status,valid_until").eq("id", sourceId).maybeSingle();
    if (error) return { error: `Could not verify this quotation notification: ${error.message}` };
    actionable = Boolean(data && quoteNeedsAttention(data.status, data.valid_until, soonThrough));
  } else if (sourceType === "order") {
    const { data, error } = await supabase.from("orders").select("status,balance_cents").eq("id", sourceId).maybeSingle();
    if (error) return { error: `Could not verify this order notification: ${error.message}` };
    actionable = Boolean(data && isActiveOrder(data.status) && data.balance_cents > 0);
  } else if (sourceType === "shipment") {
    const { data, error } = await supabase.from("shipments").select("stage,delayed,last_activity_at,vessel_cutoff_at").eq("id", sourceId).maybeSingle();
    if (error) return { error: `Could not verify this shipment notification: ${error.message}` };
    actionable = Boolean(data && shipmentNeedsAttention(data, now.getTime()));
  }

  if (!actionable) return { error: "This notification is no longer requiring attention." };
  const { error } = await supabase.from("staff_notification_reads").upsert(
    { staff_id: staff.id, source_type: sourceType, source_id: sourceId },
    { onConflict: "staff_id,source_type,source_id", ignoreDuplicates: true },
  );
  if (error) return { error: `Could not mark this notification as read: ${error.message}` };
  refresh();
  return { ok: "Marked as read." };
}

export async function approveVehicle(id: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_vehicle", { p_id: id });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.ceo.vehicles);
  revalidatePath(routes.ceo.vehicle(id));
  revalidatePath(routes.admin.vehicles);
  revalidatePath(routes.admin.vehicle(id));
  return { ok: "Approved. The Administrator still needs to mark it available before it appears on the website." };
}

export async function declineApproval(id: string, reason: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_approval", { p_id: id, p_reason: reason });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.home);
  return { ok: "Declined." };
}

export async function approveChange(id: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_vehicle_change", { p_id: id });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.ceo.vehicles);
  return { ok: "Change applied." };
}

export async function approveFeatured(id: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_featured", { p_id: id });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.home);
  return { ok: "Featured vehicle approved." };
}

export async function approveDelivery(id: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_delivery", { p_id: id });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.home);
  return { ok: "Delivery approved." };
}

export async function authoriseStaff(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const supabase = await createClient();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "") as Exclude<StaffRole, "ceo">;
  const notes = String(form.get("notes") ?? "").trim() || null;
  const { error } = await supabase.from("staff_authorisations").insert({
    email,
    role,
    notes,
    created_by: staff.id,
  });
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.staff);
  return { ok: `Authorised ${email} as ${role}. The Administrator can now create the account.` };
}

export async function revokeAuthorisationForm(id: string): Promise<void> {
  await revokeAuthorisation(id);
}

export async function revokeAuthorisation(id: string): Promise<ActionState> {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.from("staff_authorisations").update({ status: "revoked" }).eq("id", id).eq("status", "pending");
  if (error) return { error: error.message };
  revalidatePath(routes.ceo.staff);
  return { ok: "Authorisation revoked." };
}
