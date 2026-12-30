"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PillButton } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { VehicleReferenceFields } from "@/components/ui/VehicleReferenceFields";
import { useToast } from "@/components/ui/Toast";
import {
  addCost,
  createVehicle,
  markAvailable,
  relistVehicle,
  submitVehicle,
  unsubmitVehicle,
  updateVehicle,
  withdrawVehicle,
  type ActionState,
} from "@/app/admin/actions";
import {
  BodyTypeInput,
  NumericWithUnit,
  RichDescriptionEditor,
  SearchableReferenceInput,
  SpecificationsBuilder,
} from "@/app/admin/vehicles/VehicleListingFields";
import type { FormReferenceValue, StaffRole, Vehicle, VehicleStatus } from "@/lib/db/types";
import { activeReferenceOptions, vehicleConditionReferenceValue } from "@/lib/reference-data";

const empty = {
  vin: "",
  year: null,
  make: "",
  model: "",
  trim: "",
  body: "",
  body_description: "",
  fuel: "",
  transmission: "",
  drivetrain: "",
  engine: "",
  power: "",
  exterior: "",
  interior: "",
  horsepower: null,
  horsepower_unit: "hp" as const,
  torque: null,
  torque_unit: "lb-ft" as const,
  vehicle_condition: null,
  mileage: 0,
  mileage_unit: "mi" as const,
  title_status: "pending" as const,
  location: "",
  price_cents: 0,
  export_ready: false,
  description: null,
  features: [] as string[],
  specifications: [] as { name: string; value: string }[],
};

function lockedReason(status: VehicleStatus | undefined) {
  if (status === "submitted") return "Waiting for CEO approval. The record is locked. Withdraw the submission to edit again.";
  if (status === "sold") return "This vehicle is sold and cannot be edited.";
  return null;
}

function FormSection({ letter, title, children, className = "", visualReference = false }: {
  letter: string;
  title: string;
  children: React.ReactNode;
  className?: string;
  visualReference?: boolean;
}) {
  return (
    <section className={`${visualReference
      ? "rounded-xl border border-[#e5e7eb] bg-white p-3 shadow-[0_1px_2px_rgba(36,39,43,0.05)] sm:p-3.5"
      : "rounded-xl border border-[#e9eaec] bg-white p-4 shadow-[0_1px_2px_rgba(36,39,43,0.04)] sm:p-5"} ${className}`}>
      <h2 className={`${visualReference ? "mb-2.5 text-[15px]" : "mb-4 text-sm"} flex items-center gap-2 font-bold text-[#24272b]`}>
        <span className={`${visualReference ? "h-6 w-6 text-[13px]" : "h-6 w-6 text-xs"} grid place-items-center rounded-full bg-[#c62838] font-bold text-white`}>{letter}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function VehicleForm({ vehicle, references, backHref = "/admin/vehicles", visualReference = false, continueToPhotos = false, role }: {
  vehicle?: Vehicle;
  references: FormReferenceValue[];
  backHref?: string;
  visualReference?: boolean;
  continueToPhotos?: boolean;
  role?: StaffRole;
}) {
  const action = vehicle ? updateVehicle.bind(null, vehicle.id, vehicle.status) : createVehicle;
  const [state, formAction, pending] = useActionState(action, {} as ActionState);
  const v = vehicle ?? empty;
  const locked = Boolean(lockedReason(vehicle?.status));
  const lockMessage = lockedReason(vehicle?.status);
  const [features, setFeatures] = useState((v.features ?? []).join("\n"));
  const models = references.filter((item) => item.category === "make" || item.category === "model");
  const conditions = activeReferenceOptions(references, "condition").flatMap((option) => {
    const value = vehicleConditionReferenceValue(option.name);
    return value ? [{ value, label: option.name }] : [];
  });
  const conditionIsActive = conditions.some((option) => option.value === v.vehicle_condition);
  const newListing = !vehicle;
  const draftListing = newListing || vehicle?.status === "draft";
  const identityRequired = "Required to publish. Drafts may be incomplete.";
  const sectionProps = { visualReference };

  return (
    <form action={formAction} className={visualReference ? "vehicle-listing-reference space-y-3" : "space-y-4"}>
      {lockMessage && (
        <p role="status" className="rounded-xl border border-amber-border bg-amber-bg px-4 py-3 text-sm text-amber-text">
          {lockMessage}
        </p>
      )}
      <div className={`flex flex-wrap items-start justify-between ${visualReference ? "gap-3 pb-0.5" : "gap-4"}`}>
        <div>
          <Link href={backHref} className={visualReference
            ? "text-xs font-medium text-[#24272b] hover:text-[#c62838]"
            : "text-xs font-medium text-[#68717b] hover:text-[#24272b]"}>← Back to Vehicles</Link>
          <h1 className={`${visualReference ? "mt-1 text-[27px] leading-8 text-[#16191d]" : "mt-2 text-2xl text-[#24272b] sm:text-3xl"} font-display font-bold tracking-tight`}>
            {vehicle ? `Edit ${vehicle.year ?? ""} ${vehicle.make ?? ""} ${vehicle.model ?? ""}`.trim() : "Add New Vehicle Listing"}
          </h1>
          <p className={`mt-0.5 text-sm ${visualReference ? "text-[#30343a]" : "text-[#68717b]"}`}>
            {visualReference ? "Provide comprehensive details about the vehicle to create a premium listing." : "Provide comprehensive vehicle details for a premium listing."}
          </p>
        </div>
        {!locked && (
          <div className={`flex flex-wrap gap-2 ${visualReference ? "self-center" : ""}`}>
            {draftListing ? (
              <>
                <button type="submit" name="listing_action" value="draft" disabled={pending}
                  className={`${visualReference
                    ? "inline-flex h-10 items-center gap-2 rounded-lg border border-[#c62838] bg-white px-3 text-xs font-semibold text-[#c62838]"
                    : "inline-flex h-10 items-center gap-2 rounded-lg border border-[#c62838] px-4 text-sm font-semibold text-[#c62838]"} hover:bg-[#fcebed] disabled:opacity-50`}>
                  {visualReference && <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path d="M3 3h12l2 2v12H3z" /><path d="M6 3v5h8V3M6 17v-6h8v6" /></svg>}
                  Save Draft
                </button>
                <button type="submit" name="listing_action" value={continueToPhotos ? "continue_to_photos" : "publish"} disabled={pending}
                  className={`${visualReference
                    ? "inline-flex h-10 items-center gap-2 rounded-lg bg-[#c62838] px-3 text-xs font-semibold text-white"
                    : "inline-flex h-10 items-center gap-2 rounded-lg bg-[#c62838] px-4 text-sm font-semibold text-white"} hover:bg-[#a81f2e] disabled:opacity-50`}>
                  {visualReference && <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path d="m3 3 14 7-14 7 3-7-3-7Z" /><path d="M6 10h8" /></svg>}
                  {pending ? (continueToPhotos ? "Saving…" : "Publishing…") : continueToPhotos ? "Continue to Photos" : "Publish Listing"}
                </button>
              </>
            ) : (
              <>
                <button type="submit" disabled={pending} className="inline-flex h-10 items-center rounded-lg bg-[#24272b] px-4 text-sm font-semibold text-white hover:bg-[#3b4046] disabled:opacity-50">
                  {pending ? "Saving…" : "Save Changes"}
                </button>
                {continueToPhotos && (
                  <button type="submit" name="listing_action" value="continue_to_photos" disabled={pending}
                    className="inline-flex h-10 items-center rounded-lg border border-[#c62838] px-4 text-sm font-semibold text-[#c62838] hover:bg-[#fcebed] disabled:opacity-50">
                    {pending ? "Saving…" : "Continue to Photos"}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <FormSection letter="A" title="Vehicle Identity" {...sectionProps}>
        <div className={`grid gap-x-4 gap-y-2.5 ${visualReference ? "lg:grid-cols-3" : "md:grid-cols-2 xl:grid-cols-3"}`}>
          <Field label="Year *" hint={visualReference ? undefined : identityRequired}>
            {(id) => <TextInput id={id} name="year" type="number" min={1900} max={2100} step={1} placeholder="e.g. 2023" defaultValue={v.year ?? ""} disabled={locked} />}
          </Field>
          <VehicleReferenceFields values={models} initialMake={v.make ?? ""} initialModel={v.model ?? ""}
            initialMakeManual={vehicle?.make_manual} initialModelManual={vehicle?.model_manual}
            initialMakeId={vehicle?.make_reference_id} initialModelId={vehicle?.model_reference_id}
            disabled={locked} allowManual homeLayout={visualReference} />
          <Field label="Trim / Version">
            {(id) => <TextInput id={id} name="trim" placeholder="e.g. Performante, AMG G 63, Autobiography" defaultValue={v.trim ?? ""} disabled={locked} />}
          </Field>
          <BodyTypeInput id="vehicle-body-style" options={activeReferenceOptions(references, "body")}
            value={v.body ?? ""} description={v.body_description ?? ""} disabled={locked} />
          <Field label="VIN (Optional)" hint={visualReference ? "ⓘ VIN is private and will not be displayed on the public website." : "Private. Not displayed on the public website."}>
            {(id) => <TextInput id={id} name="vin" placeholder="Enter vehicle identification number" defaultValue={v.vin ?? ""} className="font-mono" maxLength={17} disabled={locked} />}
          </Field>
        </div>
      </FormSection>

      <FormSection letter="B" title="Engine and Performance" {...sectionProps}>
        <div className={`grid gap-x-4 gap-y-2.5 ${visualReference ? "lg:grid-cols-3" : "md:grid-cols-2 xl:grid-cols-3"}`}>
          <Field label="Engine">
            {(id) => <TextInput id={id} name="engine" placeholder="e.g. 4.0L Twin-Turbocharged V8" defaultValue={v.engine ?? ""} disabled={locked} />}
          </Field>
          {visualReference ? (
            <Field label="Horsepower">
              {(id) => (
                <>
                  <TextInput id={id} name="horsepower" type="number" min={0} step={1} placeholder="e.g. 657" defaultValue={v.horsepower ?? ""} disabled={locked} />
                  <input type="hidden" name="horsepower_unit" value={v.horsepower_unit ?? "hp"} />
                </>
              )}
            </Field>
          ) : (
            <NumericWithUnit label="Horsepower" name="horsepower" value={v.horsepower ?? null} unitName="horsepower_unit"
              unitValue={v.horsepower_unit ?? "hp"} units={[{ value: "hp", label: "hp" }, { value: "PS", label: "PS" }, { value: "kW", label: "kW" }]}
              placeholder="e.g. 657" disabled={locked} />
          )}
          <NumericWithUnit label="Torque" name="torque" value={v.torque ?? null} unitName="torque_unit"
            unitValue={v.torque_unit ?? "lb-ft"} units={[{ value: "lb-ft", label: "lb-ft" }, { value: "Nm", label: "Nm" }]}
            placeholder="e.g. 627" disabled={locked} />
          <SearchableReferenceInput id="vehicle-fuel" name="fuel" label="Fuel Type" placeholder="Select fuel type"
            options={activeReferenceOptions(references, "fuel")} value={v.fuel ?? ""} disabled={locked} />
          <SearchableReferenceInput id="vehicle-transmission" name="transmission" label="Transmission" placeholder="e.g. 8-Speed Automatic"
            options={activeReferenceOptions(references, "transmission")} value={v.transmission ?? ""} disabled={locked} />
          <SearchableReferenceInput id="vehicle-drivetrain" name="drivetrain" label="Drivetrain" placeholder="e.g. All-Wheel Drive with Active Torque Vectoring"
            options={activeReferenceOptions(references, "drivetrain")} value={v.drivetrain ?? ""} disabled={locked} />
          <input type="hidden" name="legacy_power" value={v.power ?? ""} />
        </div>
      </FormSection>

      <FormSection letter="C" title="Condition and Vehicle Details" {...sectionProps}>
        <div className={`grid gap-x-4 gap-y-2.5 ${visualReference ? "lg:grid-cols-3" : "md:grid-cols-2 xl:grid-cols-3"}`}>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="vehicle-mileage" className="eyebrow">Mileage</label>
            <div className="flex">
              <TextInput id="vehicle-mileage" name="mileage" type="number" min={0} step={1} placeholder="e.g. 7,642"
                defaultValue={v.mileage ?? ""} disabled={locked} className="h-10 rounded-r-none border-r-0 px-3 text-sm" />
              <select aria-label="Mileage unit" name="mileage_unit" defaultValue={v.mileage_unit ?? "mi"} disabled={locked}
                className="h-10 rounded-r-lg border border-[#dfe2e7] bg-[#f8f8f9] px-3 text-sm">
                <option value="mi">mi</option><option value="km">km</option>
              </select>
            </div>
          </div>
          <Field label="Vehicle Condition">
            {(id) => (
              <Select id={id} name="vehicle_condition" defaultValue={v.vehicle_condition ?? ""} disabled={locked}
                className={visualReference ? "h-10 rounded-lg border border-[#dfe2e7] px-3 text-sm" : undefined}>
                <option value="">Select condition</option>
                {v.vehicle_condition && !conditionIsActive && (
                  <option value={v.vehicle_condition}>
                    {v.vehicle_condition === "new" ? "New" : "Pre-owned"} (existing)
                  </option>
                )}
                {conditions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            )}
          </Field>
          {conditions.length === 0 && (
            <p className="self-end text-xs text-amber-text">
              No active vehicle conditions are configured. Ask the CEO or Administrator to add or activate a reference value.
            </p>
          )}
          {visualReference ? (
            <fieldset className="flex min-w-0 flex-col gap-1.5">
              <legend className="eyebrow">Title Status</legend>
              <div className="flex h-9 flex-wrap items-center gap-x-3 gap-y-1">
                {(["clean", "rebuilt", "pending"] as const).map((value) => (
                  <label key={value} className="inline-flex items-center gap-1.5 text-xs text-[#24272b]">
                    <input type="radio" name="title_status" value={value} defaultChecked={(v.title_status ?? "pending") === value} disabled={locked}
                      className="h-4 w-4 accent-[#c62838]" />
                    {value === "clean" ? "Clean" : value === "rebuilt" ? "Rebuilt" : "Pending"}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <Field label="Title Status">
              {(id) => (
                <Select id={id} name="title_status" defaultValue={v.title_status ?? "pending"} disabled={locked}>
                  <option value="clean">Clean</option><option value="rebuilt">Rebuilt</option><option value="pending">Pending</option>
                </Select>
              )}
            </Field>
          )}
          <Field label="Vehicle Location">
            {(id) => <TextInput id={id} name="location" placeholder="e.g. Seattle, Washington, USA" defaultValue={v.location ?? ""} disabled={locked} />}
          </Field>
          <Field label="Exterior Colour and Finish">
            {(id) => <TextInput id={id} name="exterior" placeholder="e.g. Verde Turbine (Matte Olive Green)" defaultValue={v.exterior ?? ""} disabled={locked} />}
          </Field>
          <Field label="Interior Colour and Finish">
            {(id) => <TextInput id={id} name="interior" placeholder="e.g. Nero Cosmus Black Alcantara and Leather" defaultValue={v.interior ?? ""} disabled={locked} />}
          </Field>
          {visualReference ? (
            <div className="flex flex-col gap-1.5">
              <span className="eyebrow">Export Status</span>
              <label className="flex h-9 items-center gap-2 text-xs text-[#24272b]">
                <input type="checkbox" name="export_ready" defaultChecked={v.export_ready} disabled={locked}
                  className="peer sr-only" />
                <span aria-hidden className="relative h-5 w-10 rounded-full bg-[#b7bcc2] transition-colors peer-checked:bg-[#2c8a47] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#c62838]">
                  <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow" />
                </span>
                <span>Export-Ready</span><span aria-hidden className="text-[#2c8a47]">✓</span>
              </label>
            </div>
          ) : (
            <label className="flex items-center gap-3 rounded-lg border border-[#e9eaec] px-3 py-2.5 text-sm md:col-span-2 xl:col-span-1">
              <input type="checkbox" name="export_ready" defaultChecked={v.export_ready} className="h-4 w-4 accent-[#c62838]" disabled={locked} />
              <span><span className="block font-semibold text-[#24272b]">Export-Ready</span><span className="text-xs text-[#68717b]">Verified for export</span></span>
            </label>
          )}
        </div>
      </FormSection>

      <div className={`grid gap-3 ${visualReference ? "lg:grid-cols-2" : "xl:grid-cols-2"}`}>
        <FormSection letter="D" title="Additional Specifications" {...sectionProps}>
          <SpecificationsBuilder
            initial={visualReference && !vehicle ? Array.from({ length: 4 }, () => ({ name: "", value: "" })) : v.specifications ?? []}
            disabled={locked}
            visualReference={visualReference}
          />
        </FormSection>

        <FormSection letter="E" title="Vehicle Description" {...sectionProps}>
          <RichDescriptionEditor value={v.description ?? ""} disabled={locked} visualReference={visualReference} />
        </FormSection>
      </div>

      <div className={`grid gap-3 ${visualReference ? "lg:grid-cols-2" : "xl:grid-cols-2"}`}>
        <FormSection letter="F" title="Highlights and Key Features" {...sectionProps}>
          {visualReference ? (
            <div className="space-y-1">
              <p className="text-xs text-[#68717b]">Add the important features customers should notice. Enter one feature per line.</p>
              <label htmlFor="vehicle-features" className="sr-only">Key Features</label>
              <TextArea id="vehicle-features" name="features" value={features} maxLength={6000} disabled={locked}
                onChange={(event) => setFeatures(event.target.value)} placeholder={"e.g.\n4.0L Twin-Turbocharged V8 Engine\n8-Speed Automatic Transmission\nPermanent All-Wheel Drive"}
                className="min-h-24" />
              <p className="text-xs text-[#68717b]">{features.split(/\r?\n/).filter((line) => line.trim()).length} / 40 features</p>
            </div>
          ) : (
            <Field label="Key Features" hint="Add one feature per line. A maximum of 40 features is allowed.">
              {(id) => (
                <>
                  <TextArea id={id} name="features" value={features} maxLength={6000} disabled={locked}
                    onChange={(event) => setFeatures(event.target.value)} placeholder={"e.g.\n4.0L Twin-Turbocharged V8 Engine\n8-Speed Automatic Transmission\nPermanent All-Wheel Drive"}
                    className="min-h-36" />
                  <p className="text-right text-xs text-[#68717b]">{features.split(/\r?\n/).filter((line) => line.trim()).length} / 40 features</p>
                </>
              )}
            </Field>
          )}
        </FormSection>

        <FormSection letter="G" title="Pricing and Listing Availability" {...sectionProps}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Vehicle Price *" hint="Required to publish. Price in US dollars.">
              {(id) => (
                <div className="flex">
                  <TextInput id={id} name="price" type="number" min={0} step="0.01" placeholder="Enter vehicle price in USD"
                    defaultValue={v.price_cents ? v.price_cents / 100 : ""} disabled={locked} className="h-10 rounded-r-none border-r-0 px-3 text-sm" />
                  <span className="grid h-10 place-items-center rounded-r-lg border border-[#dfe2e7] bg-[#f8f8f9] px-3 text-xs font-semibold text-[#68717b]">USD</span>
                </div>
              )}
            </Field>
            <div className="flex flex-col gap-1.5">
              <span className="eyebrow">Availability</span>
              <div className="flex h-9 items-center gap-2">
                <span aria-hidden className={`relative h-5 w-10 rounded-full ${vehicle?.status === "draft" ? "bg-[#b7bcc2]" : "bg-[#2c8a47]"}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow ${vehicle?.status === "draft" ? "left-0.5" : "left-[22px]"}`} />
                </span>
                <span className="text-xs text-[#24272b]">{vehicle?.status === "draft" ? "Draft" : "Available"}</span>
              </div>
              <p className="text-[11px] leading-4 text-[#68717b]">
                {vehicle?.status === "draft" ? "This draft is not visible on the public website." : "This listing will be visible on the public website."}
              </p>
            </div>
          </div>
        </FormSection>
      </div>

      {vehicle && role !== "ceo" && (vehicle.status === "approved" || vehicle.status === "available" || vehicle.status === "reserved") && (
        <Field label="Reason for a change the CEO approves" hint="Required if an administrator changes price, VIN, year, make, model, description, or features.">
          {(id) => <TextInput id={id} name="change_reason" placeholder="Explain why this listing needs a change" />}
        </Field>
      )}
      {state.error && <p role="alert" className="rounded-lg bg-[#fcebed] px-4 py-3 text-sm text-[#a81f2e]">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-success">{state.ok}</p>}
    </form>
  );
}

function useToastActionResult(state: ActionState) {
  const toast = useToast();
  const seen = useRef<ActionState>({});
  useEffect(() => {
    if (state.error && state.error !== seen.current.error) toast.error(state.error);
    if (state.ok && state.ok !== seen.current.ok) toast.ok(state.ok);
    seen.current = state;
  }, [state, toast]);
}

export function StatusActions({ id, status, ceoLabels = false }: { id: string; status: VehicleStatus; ceoLabels?: boolean }) {
  const [submitState, submitAction, submitPending] = useActionState(submitVehicle.bind(null, id), {} as ActionState);
  const [unsubmitState, unsubmitAction, unsubmitPending] = useActionState(unsubmitVehicle.bind(null, id), {} as ActionState);
  const [availableState, availableAction, availablePending] = useActionState(markAvailable.bind(null, id), {} as ActionState);
  const [withdrawState, withdrawAction, withdrawPending] = useActionState(withdrawVehicle.bind(null, id), {} as ActionState);
  const [relistState, relistAction, relistPending] = useActionState(relistVehicle.bind(null, id), {} as ActionState);
  useToastActionResult(submitState);
  useToastActionResult(unsubmitState);
  useToastActionResult(availableState);
  useToastActionResult(withdrawState);
  useToastActionResult(relistState);
  const busy = submitPending || unsubmitPending || availablePending || withdrawPending || relistPending;

  return (
    <div className="flex flex-col gap-3">
      {status === "submitted" && (
        <p role="status" className="rounded-panel border border-amber-border bg-amber-bg px-4 py-3 text-sm text-amber-text">
          Submitted to the CEO. Editing is locked until you withdraw the submission or the CEO decides.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {status === "draft" && (
          <>
            <form action={availableAction}>
              <PillButton type="submit" variant="primary" size="sm" disabled={busy}>{availablePending ? "Publishing…" : ceoLabels ? "Publish Vehicle" : "List as available"}</PillButton>
            </form>
            {!ceoLabels && (
              <form action={submitAction}>
                <PillButton type="submit" variant="outline" size="sm" arrow={false} disabled={busy}>{submitPending ? "Submitting…" : "Submit for CEO approval"}</PillButton>
              </form>
            )}
          </>
        )}
        {status === "submitted" && (
          <form action={unsubmitAction}>
            <PillButton type="submit" variant="outline" size="sm" arrow={false} disabled={busy}>{unsubmitPending ? "Updating…" : "Withdraw submission"}</PillButton>
          </form>
        )}
        {status === "approved" && (
          <form action={availableAction} className="flex flex-wrap items-center gap-2">
            <PillButton type="submit" variant="primary" size="sm" disabled={busy}>{availablePending ? "Publishing…" : ceoLabels ? "Publish Vehicle" : "Mark available"}</PillButton>
            <p className="text-sm text-slate">Puts this vehicle on the public website.</p>
          </form>
        )}
        {status === "withdrawn" && (
          <form action={relistAction}>
            <PillButton type="submit" variant="primary" size="sm" disabled={busy}>{relistPending ? (ceoLabels ? "Publishing…" : "Relisting…") : ceoLabels ? "Publish Vehicle" : "Relist vehicle"}</PillButton>
          </form>
        )}
        {status !== "withdrawn" && status !== "sold" && (
          <form action={withdrawAction} className="flex flex-wrap gap-2">
            <input name="reason" required placeholder="Reason to unlist" disabled={busy} className="h-9 rounded-full border border-silver px-3 text-sm disabled:opacity-60" />
            <PillButton type="submit" variant="outline" size="sm" arrow={false} disabled={busy}>{withdrawPending ? "Unlisting…" : "Unlist Vehicle"}</PillButton>
          </form>
        )}
      </div>
    </div>
  );
}

export function AddCostForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(addCost.bind(null, id), {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <Field label="Kind">
        {(fieldId) => (
          <Select id={fieldId} name="kind" required>
            <option value="purchase">Purchase</option><option value="platform_fees">Platform fees</option>
            <option value="transport">Transport</option><option value="repair">Repair</option><option value="other">Other</option>
          </Select>
        )}
      </Field>
      <Field label="Amount (USD)">{(fieldId) => <TextInput id={fieldId} name="amount" type="number" min={0} step="0.01" required className="tabular" />}</Field>
      <Field label="Note" className="sm:col-span-2">{(fieldId) => <TextInput id={fieldId} name="note" />}</Field>
      <div className="sm:col-span-2">
        <PillButton type="submit" variant="outline" size="sm" arrow={false} disabled={pending}>Add cost entry</PillButton>
        {state.error && <p role="alert" className="mt-2 text-sm text-crimson">{state.error}</p>}
        {state.ok && <p role="status" className="mt-2 text-sm text-success">{state.ok}</p>}
      </div>
    </form>
  );
}
