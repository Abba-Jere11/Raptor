"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import type { Vehicle, VehicleStatus } from "@/lib/db/types";
import { routes } from "@/lib/routes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { canonicalBodyTypeReferenceName, validateVehicleReferences } from "@/lib/reference-data";
import { loadActiveReferences } from "@/lib/reference-queries";
import { parseVehicleCost, parseVehicleNumbers } from "@/lib/vehicle-input";
import { sanitizeVehicleDescription } from "@/lib/vehicle-description";

export type ActionState = { error?: string; ok?: string };

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

/** Description paragraphs and one feature per line, as shown on the public vehicle page. */
function wording(form: FormData): { description: string | null; features: string[] } | string {
  const rawDescription = String(form.get("description") ?? "").replace(/\r\n/g, "\n");
  const description = sanitizeVehicleDescription(rawDescription);
  const features = String(form.get("features") ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
  if (description.length > 20000) return "Keep the description under 20,000 characters.";
  if (features.length > 40) return "List at most 40 features.";
  if (features.some((f) => f.length > 120)) return "Keep each feature under 120 characters.";
  return { description: description || null, features };
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((item, i) => item === b[i]);

type VehicleSpecification = { name: string; value: string };
type VehicleEditorValues = {
  vehicle_condition: "new" | "pre_owned" | null;
  mileage_unit: "mi" | "km";
  horsepower: number | null;
  horsepower_unit: "hp" | "PS" | "kW";
  torque: number | null;
  torque_unit: "lb-ft" | "Nm";
  specifications: VehicleSpecification[];
};

function vehicleSpecifications(form: FormData): VehicleSpecification[] | string {
  let value: unknown;
  try {
    value = JSON.parse(String(form.get("specifications") ?? "[]"));
  } catch {
    return "Vehicle specifications could not be read.";
  }
  if (!Array.isArray(value)) return "Vehicle specifications must be a list.";
  const rows: VehicleSpecification[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || !("name" in item) || !("value" in item)
      || typeof item.name !== "string" || typeof item.value !== "string") {
      return "Every specification needs a name and value.";
    }
    const name = item.name.trim();
    const specificationValue = item.value.trim();
    if (!name && !specificationValue) continue;
    if (!name || !specificationValue) return "Complete both the name and value for each specification.";
    if (name.length > 120 || specificationValue.length > 2000) {
      return "Specification names must be under 120 characters and values under 2,000 characters.";
    }
    rows.push({ name, value: specificationValue });
  }
  return rows;
}

function optionalInteger(form: FormData, key: string, label: string, max: number): number | null | string {
  const raw = String(form.get(key) ?? "").trim();
  if (!raw) return null;
  if (!/^\d+$/.test(raw)) return `Enter a whole number for ${label}.`;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value > max) return `Enter a valid ${label}.`;
  return value;
}

function vehicleEditorFields(form: FormData): VehicleEditorValues | { error: string } {
  const vehicleCondition = String(form.get("vehicle_condition") ?? "") || null;
  const mileageUnit = String(form.get("mileage_unit") ?? "mi");
  const horsepowerUnit = String(form.get("horsepower_unit") ?? "hp");
  const torqueUnit = String(form.get("torque_unit") ?? "lb-ft");
  if (vehicleCondition && vehicleCondition !== "new" && vehicleCondition !== "pre_owned") return { error: "Choose New or Pre-owned vehicle condition." };
  if (mileageUnit !== "mi" && mileageUnit !== "km") return { error: "Choose miles or kilometres." };
  if (!["hp", "PS", "kW"].includes(horsepowerUnit)) return { error: "Choose a valid horsepower unit." };
  if (torqueUnit !== "lb-ft" && torqueUnit !== "Nm") return { error: "Choose a valid torque unit." };
  const horsepower = optionalInteger(form, "horsepower", "horsepower", 10000);
  if (typeof horsepower === "string") return { error: horsepower };
  const torque = optionalInteger(form, "torque", "torque", 100000);
  if (typeof torque === "string") return { error: torque };
  const specifications = vehicleSpecifications(form);
  if (typeof specifications === "string") return { error: specifications };
  return {
    vehicle_condition: vehicleCondition as "new" | "pre_owned" | null,
    mileage_unit: mileageUnit as "mi" | "km",
    horsepower,
    horsepower_unit: horsepowerUnit as "hp" | "PS" | "kW",
    torque,
    torque_unit: torqueUnit as "lb-ft" | "Nm",
    specifications,
  };
}

function vehicleFields(
  form: FormData,
  words: { description: string | null; features: string[] },
  numbers: Exclude<ReturnType<typeof parseVehicleNumbers>, { error: string }>,
  editor: VehicleEditorValues,
) {
  return {
    ...words,
    ...numbers,
    ...editor,
    make: String(form.get("make") ?? "") || null,
    model: String(form.get("model") ?? "") || null,
    make_manual: form.get("make_manual") === "1",
    model_manual: form.get("model_manual") === "1",
    make_reference_id: String(form.get("make_id") ?? "") || null,
    model_reference_id: String(form.get("model_id") ?? "") || null,
    trim: text(form, "trim") || null,
    body: String(form.get("body") ?? "") || null,
    body_description: text(form, "body_description") || null,
    fuel: String(form.get("fuel") ?? "") || null,
    transmission: String(form.get("transmission") ?? "") || null,
    drivetrain: String(form.get("drivetrain") ?? "") || null,
    engine: text(form, "engine") || null,
    power: editor.horsepower === null ? text(form, "legacy_power") || null : `${editor.horsepower} ${editor.horsepower_unit}`,
    exterior: text(form, "exterior") || null,
    interior: text(form, "interior") || null,
    location: text(form, "location") || null,
    export_ready: form.get("export_ready") === "on",
  };
}

function vehicleSelection(fields: ReturnType<typeof vehicleFields>) {
  return {
    makeManual: fields.make_manual, modelManual: fields.model_manual,
    makeId: fields.make_reference_id, modelId: fields.model_reference_id,
  };
}

type ContinueVehicle = Pick<Vehicle,
  | "vin" | "year" | "make" | "model" | "make_manual" | "model_manual"
  | "make_reference_id" | "model_reference_id" | "trim" | "body" | "body_description"
  | "fuel" | "transmission" | "drivetrain" | "engine" | "power" | "horsepower"
  | "horsepower_unit" | "torque" | "torque_unit" | "vehicle_condition" | "mileage"
  | "mileage_unit" | "title_status" | "location" | "price_cents" | "description"
  | "features" | "specifications" | "exterior" | "interior" | "export_ready"
>;

function retainExistingValues(form: FormData, current: ContinueVehicle) {
  const retained = new FormData();
  form.forEach((value, key) => retained.append(key, value));
  const preserve = (key: string, value: string | number | null | undefined) => {
    const submitted = retained.get(key);
    if ((submitted === null || (typeof submitted === "string" && !submitted.trim()))
      && value !== null && value !== undefined && String(value) !== "") {
      retained.set(key, String(value));
    }
  };

  preserve("vin", current.vin);
  preserve("year", current.year);
  preserve("make", current.make);
  preserve("model", current.model);
  preserve("make_manual", current.make_manual ? "1" : "");
  preserve("model_manual", current.model_manual ? "1" : "");
  preserve("make_id", current.make_reference_id);
  preserve("model_id", current.model_reference_id);
  preserve("trim", current.trim);
  preserve("body", current.body);
  preserve("body_description", current.body_description);
  preserve("fuel", current.fuel);
  preserve("transmission", current.transmission);
  preserve("drivetrain", current.drivetrain);
  preserve("engine", current.engine);
  preserve("legacy_power", current.power);
  preserve("horsepower", current.horsepower);
  preserve("horsepower_unit", current.horsepower_unit);
  preserve("torque", current.torque);
  preserve("torque_unit", current.torque_unit);
  preserve("vehicle_condition", current.vehicle_condition);
  preserve("mileage", current.mileage);
  preserve("mileage_unit", current.mileage_unit);
  preserve("title_status", current.title_status);
  preserve("location", current.location);
  preserve("price", `${Math.floor(current.price_cents / 100)}.${String(current.price_cents % 100).padStart(2, "0")}`);
  preserve("description", current.description);
  preserve("features", (current.features ?? []).join("\n"));
  preserve("specifications", JSON.stringify(current.specifications ?? []));
  preserve("exterior", current.exterior);
  preserve("interior", current.interior);
  preserve("export_ready", current.export_ready ? "on" : "");
  return retained;
}

function revalidateVehicle(id: string) {
  revalidatePath(routes.admin.vehicles);
  revalidatePath(routes.admin.vehicle(id));
  revalidatePath(routes.admin.today);
  revalidatePath(routes.ceo.vehicles);
  revalidatePath(routes.ceo.vehicle(id));
  revalidatePath(routes.ceo.vehicleMedia(id));
  revalidatePath(routes.ceo.approvals);
  revalidatePath(routes.home);
  revalidatePath(routes.inventory);
}

export async function createVehicle(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["administrator", "ceo"]);
  const intent = String(form.get("listing_action") ?? "publish");
  if (intent !== "draft" && intent !== "publish" && intent !== "continue_to_photos") {
    return { error: "Choose Save Draft, Continue to Photos, or Publish Listing." };
  }
  if (intent === "continue_to_photos" && staff.role !== "ceo") {
    return { error: "Only the CEO can continue to vehicle media." };
  }
  const draft = intent === "draft" || intent === "continue_to_photos";
  if (!draft && (
    !String(form.get("year") ?? "").trim() ||
    !String(form.get("make") ?? "").trim() ||
    !String(form.get("model") ?? "").trim() ||
    !String(form.get("price") ?? "").trim()
  )) {
    return { error: "Year, make, model, and vehicle price are required to publish a listing." };
  }
  const words = wording(form);
  if (typeof words === "string") return { error: words };
  const numbers = parseVehicleNumbers(form, draft);
  if ("error" in numbers) return numbers;
  const editor = vehicleEditorFields(form);
  if ("error" in editor) return editor;
  const fields = vehicleFields(form, words, numbers, editor);
  if (!draft && (fields.year === null || !fields.make || !fields.model || !String(form.get("price") ?? "").trim())) {
    return { error: "Year, make, model, and vehicle price are required to publish a listing." };
  }
  let references;
  try {
    references = await loadActiveReferences(["make", "model", "body", "fuel", "transmission", "drivetrain", "condition"]);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Approved reference values could not be loaded." };
  }
  fields.body = canonicalBodyTypeReferenceName(references, fields.body, fields) ?? fields.body;
  const referenceError = validateVehicleReferences(references, fields, undefined, vehicleSelection(fields));
  if (referenceError) return { error: referenceError };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .insert({
      ...fields,
      created_by: staff.id,
      status: draft ? "draft" : "available",
    })
    .select("id")
    .single();
  if (error || !data) return { error: error?.message ?? "The vehicle could not be created." };
  revalidateVehicle(data.id);
  if (intent === "continue_to_photos") redirect(routes.ceo.vehicleMedia(data.id));
  redirect(staff.role === "ceo" ? routes.ceo.vehicle(data.id) : routes.admin.vehicle(data.id));
}

export async function updateVehicle(id: string, currentStatus: VehicleStatus, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["administrator", "ceo"]);
  if (currentStatus === "sold") {
    return { error: "This vehicle is sold and cannot be edited." };
  }
  if (currentStatus === "submitted" && staff.role !== "ceo") {
    return { error: "This vehicle is with the CEO. Withdraw the submission before editing." };
  }
  const intent = String(form.get("listing_action") ?? "save");
  if (!["save", "draft", "publish", "continue_to_photos"].includes(intent)) {
    return { error: "Choose a valid listing action." };
  }
  if (intent === "continue_to_photos" && staff.role !== "ceo") {
    return { error: "Only the CEO can continue to vehicle media." };
  }
  const supabase = await createClient();
  const { data: current, error: currentError } = await supabase.from("vehicles")
    .select("vin,year,make,model,make_manual,model_manual,make_reference_id,model_reference_id,trim,body,body_description,fuel,transmission,drivetrain,engine,power,horsepower,horsepower_unit,torque,torque_unit,vehicle_condition,mileage,mileage_unit,title_status,price_cents,description,features,specifications,exterior,interior,location,export_ready")
    .eq("id", id).single();
  if (currentError || !current) return { error: currentError?.message ?? "The vehicle could not be loaded." };
  const submittedForm = intent === "continue_to_photos" ? retainExistingValues(form, current) : form;
  const words = wording(submittedForm);
  if (typeof words === "string") return { error: words };
  const draft = intent === "draft" || ((intent === "save" || intent === "continue_to_photos") && currentStatus === "draft");
  const allowIncomplete = draft || currentStatus === "withdrawn";
  const numbers = parseVehicleNumbers(submittedForm, allowIncomplete);
  if ("error" in numbers) return numbers;
  const editor = vehicleEditorFields(submittedForm);
  if ("error" in editor) return editor;
  const next = vehicleFields(submittedForm, words, numbers, editor);
  if (intent === "publish" && (next.year === null || !next.make || !next.model || !String(submittedForm.get("price") ?? "").trim())) {
    return { error: "Year, make, model, and vehicle price are required to publish a listing." };
  }
  let references;
  try {
    references = await loadActiveReferences(["make", "model", "body", "fuel", "transmission", "drivetrain", "condition"]);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Approved reference values could not be loaded." };
  }
  next.body = canonicalBodyTypeReferenceName(references, next.body, next) ?? next.body;
  const referenceError = validateVehicleReferences(references, next, current, vehicleSelection(next));
  if (referenceError) return { error: referenceError };

  // CEO can edit consequential fields directly. Administrator still proposes them on live listings.
  if (staff.role === "ceo" || currentStatus === "draft" || currentStatus === "withdrawn") {
    const { error } = await supabase.from("vehicles").update({
      ...next,
      ...(intent === "publish" && currentStatus === "draft" ? { status: "available" as const } : {}),
    }).eq("id", id);
    if (error) return { error: error.message };
    revalidateVehicle(id);
    if (intent === "continue_to_photos") redirect(routes.ceo.vehicleMedia(id));
    return { ok: "Saved." };
  }

  if (currentStatus === "approved" || currentStatus === "available" || currentStatus === "reserved") {
    if (current) {
      const payload: Record<string, string | number | boolean | string[] | null> = {};
      if (next.description !== current.description) payload.description = next.description;
      if (!sameList(next.features, current.features ?? [])) payload.features = next.features;
      if (next.vin !== current.vin) payload.vin = next.vin;
      if (next.year !== current.year) payload.year = next.year;
      if (next.make !== current.make || next.model !== current.model ||
          next.make_manual !== current.make_manual || next.model_manual !== current.model_manual ||
          next.make_reference_id !== current.make_reference_id || next.model_reference_id !== current.model_reference_id) {
        payload.make = next.make;
        payload.model = next.model;
        payload.make_manual = next.make_manual;
        payload.model_manual = next.model_manual;
        payload.make_reference_id = next.make_reference_id;
        payload.model_reference_id = next.model_reference_id;
      }
      if (next.price_cents !== current.price_cents) payload.price_cents = next.price_cents;
      if (Object.keys(payload).length) {
        const { error } = await supabase.rpc("propose_vehicle_change", {
          p_vehicle_id: id,
          p_payload: payload,
          p_reason: text(submittedForm, "change_reason") || "Consequential field change",
        });
        if (error) return { error: error.message };
      }
    }
    const { error } = await supabase
      .from("vehicles")
      .update({
        trim: next.trim,
        body: next.body,
        fuel: next.fuel,
        transmission: next.transmission,
        drivetrain: next.drivetrain,
        engine: next.engine,
        power: next.power,
        vehicle_condition: next.vehicle_condition,
        mileage_unit: next.mileage_unit,
        horsepower: next.horsepower,
        horsepower_unit: next.horsepower_unit,
        torque: next.torque,
        torque_unit: next.torque_unit,
        specifications: next.specifications,
        exterior: next.exterior,
        interior: next.interior,
        mileage: next.mileage,
        title_status: next.title_status,
        location: next.location,
        export_ready: next.export_ready,
      })
      .eq("id", id);
    if (error) return { error: error.message };
    revalidateVehicle(id);
    if (intent === "continue_to_photos") redirect(routes.ceo.vehicleMedia(id));
    return { ok: "Saved. Price, identity and wording changes, if any, went to the CEO as an approval." };
  }

  const { error } = await supabase.from("vehicles").update(next).eq("id", id);
  if (error) return { error: error.message };
  revalidateVehicle(id);
  if (intent === "continue_to_photos") redirect(routes.ceo.vehicleMedia(id));
  return { ok: "Saved." };
}

export async function setVehicleStatus(id: string, status: VehicleStatus, reason?: string): Promise<ActionState> {
  await requireStaff(["administrator", "ceo"]);
  const supabase = await createClient();
  const patch: { status: VehicleStatus; withdrawn_reason?: string | null } = { status };
  if (status === "withdrawn") patch.withdrawn_reason = reason ?? "";
  if (status === "available") patch.withdrawn_reason = null;
  const { error } = await supabase.from("vehicles").update(patch).eq("id", id);
  if (error) return { error: error.message };
  revalidateVehicle(id);
  if (status === "available") return { ok: "Listed on the website." };
  if (status === "withdrawn") return { ok: "Unlisted. The record, photos and enquiries are kept." };
  if (status === "submitted") return { ok: "Sent to the CEO for approval." };
  return { ok: `Status is now ${status}.` };
}

export async function withdrawVehicle(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  return setVehicleStatus(id, "withdrawn", String(form.get("reason") ?? ""));
}

export async function relistVehicle(id: string, _prev: ActionState, _form: FormData): Promise<ActionState> {
  return setVehicleStatus(id, "available");
}

export async function submitVehicle(id: string, _prev: ActionState, _form: FormData): Promise<ActionState> {
  return setVehicleStatus(id, "submitted");
}

export async function unsubmitVehicle(id: string, _prev: ActionState, _form: FormData): Promise<ActionState> {
  return setVehicleStatus(id, "draft");
}

export async function markAvailable(id: string, _prev: ActionState, _form: FormData): Promise<ActionState> {
  return setVehicleStatus(id, "available");
}

export async function addCost(id: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["administrator"]);
  const cost = parseVehicleCost(form);
  if ("error" in cost) return cost;
  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_costs").insert({
    vehicle_id: id,
    ...cost,
    note: text(form, "note") || null,
    recorded_by: staff.id,
  });
  if (error) return { error: error.message };
  revalidatePath(routes.admin.vehicle(id));
  return { ok: "Cost recorded. You cannot see cost totals — the CEO can." };
}

export async function createStaffFromAuthorisation(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { staff } = await requireStaff(["administrator"]);
  const authorisationId = text(form, "authorisation_id");
  const name = text(form, "name");
  const supabase = await createClient();
  const { data: authz, error: authzError } = await supabase
    .from("staff_authorisations")
    .select("*")
    .eq("id", authorisationId)
    .eq("status", "pending")
    .single();
  if (authzError || !authz) return { error: "That authorisation is not open." };

  const admin = createAdminClient();
  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const invited = await admin.auth.admin.inviteUserByEmail(authz.email, {
    redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(routes.reset)}`,
    data: { name, invited_by: staff.id },
  });
  if (invited.error || !invited.data.user) return { error: invited.error?.message ?? "The invite could not be sent." };

  const { error } = await supabase.rpc("consume_authorisation", {
    p_authorisation_id: authorisationId,
    p_user_id: invited.data.user.id,
    p_name: name,
  });
  if (error) return { error: error.message };
  revalidatePath(routes.admin.staff);
  return { ok: `Invite sent to ${authz.email}. Locally the email is in the mail viewer.` };
}

export async function deactivateStaffForm(id: string): Promise<void> {
  await deactivateStaff(id);
}

export async function resetTwoStepForm(id: string): Promise<void> {
  await resetTwoStep(id);
}

export async function deactivateStaff(id: string): Promise<ActionState> {
  await requireStaff(["administrator"]);
  const supabase = await createClient();
  const { error } = await supabase.from("staff_users").update({ status: "deactivated" }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath(routes.admin.staff);
  return { ok: "Account deactivated." };
}

export async function resetTwoStep(id: string): Promise<ActionState> {
  await requireStaff(["administrator"]);
  const supabase = await createClient();
  const { data: target } = await supabase.from("staff_users").select("role,email").eq("id", id).single();
  if (!target || target.role === "ceo") return { error: "The CEO's two-step cannot be reset here." };
  const admin = createAdminClient();
  const factors = await admin.auth.admin.mfa.listFactors({ userId: id });
  for (const f of factors.data?.factors ?? []) {
    await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: id });
  }
  await supabase.rpc("log_event", { p_action: "reset_two_step", p_table: "staff_users", p_row: id, p_after: { email: target.email } });
  revalidatePath(routes.admin.staff);
  return { ok: "Two-step reset. They will enrol again at next sign-in." };
}
