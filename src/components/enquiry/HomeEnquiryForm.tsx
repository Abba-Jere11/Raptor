"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { QuotationDestinationFields } from "@/components/enquiry/QuotationDestinationFields";
import { SourcingDestinationFields } from "@/components/enquiry/SourcingDestinationFields";
import { VehiclePhoto } from "@/components/inventory/VehiclePhoto";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { VehicleReferenceFields } from "@/components/ui/VehicleReferenceFields";
import type { FormReferenceValue, PublicDestination, PublicDestinationRate } from "@/lib/db/types";
import { submitEnquiry, type EnquiryState } from "@/lib/enquiry-actions";
import { MIN_FILL_MS, STARTED_FIELD } from "@/lib/enquiries";
import { activeReferenceOptions } from "@/lib/reference-data";
import { routes } from "@/lib/routes";

export type HomeVehicleOption = {
  id: string;
  label: string;
  make: string;
  model: string;
  stockNumber: string;
  coverId: string | null;
};

type EnquiryType = "general" | "vehicle" | "sourcing" | "quote";

const TYPES: { value: EnquiryType; label: string; description: string }[] = [
  { value: "general", label: "General Enquiry", description: "Questions about Raptors" },
  { value: "vehicle", label: "Vehicle Enquiry", description: "Ask about a listed vehicle" },
  { value: "sourcing", label: "Vehicle Sourcing Request", description: "Let us find your vehicle" },
  { value: "quote", label: "Quote Request", description: "Request pricing and shipping" },
];

function TypeIcon({ type }: { type: EnquiryType }) {
  const paths: Record<EnquiryType, string> = {
    general: "M4 5h16v11H9l-5 3V5Zm4 5h8M8 13h5",
    vehicle: "M4 14l2-6h12l2 6v5h-2v-2H6v2H4v-5Zm1 0h14M7 16h.01M17 16h.01",
    sourcing: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4 4",
    quote: "M7 4h10v16H7zM10 4V2h4v2M10 9h4M10 12h4M10 15h4",
  };
  return <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[type]} /></svg>;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="flex items-center gap-3 font-display text-sm font-bold tracking-tight text-charcoal sm:text-base"><span className="h-5 w-0.5 rounded-full bg-crimson" />{children}</h3>;
}

export function HomeEnquiryForm({
  sourcePath,
  vehicleOptions,
  references,
  destinations,
  destinationRates,
}: {
  sourcePath: string;
  vehicleOptions: HomeVehicleOption[];
  references: FormReferenceValue[];
  destinations: PublicDestination[];
  destinationRates: PublicDestinationRate[];
}) {
  const [type, setType] = useState<EnquiryType>("general");
  const [topic, setTopic] = useState("General enquiry");
  const [vehicleId, setVehicleId] = useState("");
  const [state, action, pending] = useActionState<EnquiryState, FormData>(submitEnquiry, {});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const startedTimer = window.setTimeout(() => setStartedAt(Date.now()), 0);
    const readyTimer = window.setTimeout(() => setReady(true), MIN_FILL_MS);
    return () => { window.clearTimeout(startedTimer); window.clearTimeout(readyTimer); };
  }, []);
  useEffect(() => {
    if (!state.field || state.field === "destination") return;
    formRef.current?.querySelector<HTMLElement>(`[name="${state.field}"]`)?.focus();
  }, [state.field]);

  const vehicle = vehicleOptions.find((item) => item.id === vehicleId);
  const isVehicle = type === "vehicle" || type === "quote";
  const subject = type === "sourcing" ? "Vehicle sourcing request" : type === "vehicle" ? "Existing inventory enquiry" : topic;

  return (
    <div className="overflow-hidden rounded-[1.25rem] bg-white text-charcoal shadow-[0_20px_65px_rgba(0,0,0,0.2)] lg:grid lg:grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="border-b border-platinum bg-[#f7f7f8] p-5 sm:p-6 lg:flex lg:flex-col lg:border-b-0 lg:border-r lg:p-5">
        <p className="eyebrow mb-3 px-1">How can we help?</p>
        <div role="group" aria-label="Enquiry type" className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
          {TYPES.map((item) => (
            <button key={item.value} type="button" aria-pressed={type === item.value} disabled={pending || state.done} onClick={() => setType(item.value)}
              className={`flex min-h-14 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${type === item.value ? "bg-crimson text-white shadow-sm" : "text-charcoal hover:bg-platinum"}`}>
              <TypeIcon type={item.value} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-5">{item.label}</span>
                <span className={`mt-0.5 block text-[11px] leading-4 ${type === item.value ? "text-white/80" : "text-slate"}`}>{item.description}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="mt-5 rounded-xl bg-charcoal p-4 text-white lg:mt-auto">
          <p className="text-sm font-semibold">Need a little help?</p>
          <p className="mt-1 text-xs leading-5 text-white/70">Our team is here to guide you.</p>
          <a href={routes.contact} className="mt-3 inline-block text-xs font-semibold text-white underline underline-offset-4">Contact our team</a>
        </div>
      </aside>

      <div className="min-w-0 p-5 sm:p-7 lg:p-8 xl:p-10">
        {state.done ? (
          <div role="status" className="rounded-xl border border-platinum bg-canvas p-6">
            <p className="font-display text-xl font-semibold">{type === "quote" ? "Your request is with us." : "Your message is with us."}</p>
            {state.reference && <p className="mt-3 text-sm text-slate">Your reference is <span className="font-mono font-medium text-charcoal">{state.reference}</span>. Keep it for any reply.</p>}
            <p className="mt-3 text-sm text-charcoal">A member of the team will reply to you by email.</p>
          </div>
        ) : (
          <form ref={formRef} action={action} onReset={(event) => event.preventDefault()} noValidate
            className="space-y-7 [&_.eyebrow]:text-[11px] [&_.eyebrow]:font-semibold [&_.eyebrow]:tracking-[0.04em] [&_input:not([type=hidden])]:rounded-lg [&_select]:rounded-lg [&_textarea]:rounded-lg">
            <input type="hidden" name="kind" value={type === "quote" ? "quote_request" : "enquiry"} />
            <input type="hidden" name="source_path" value={sourcePath} />
            <input type="hidden" name={STARTED_FIELD} value={startedAt ?? ""} />
            <input type="hidden" name="preferred" value="email" />
            {type !== "quote" && <input type="hidden" name="subject" value={subject} />}
            {type === "sourcing" && <input type="hidden" name="sourcing_request" value="1" />}

            {isVehicle && (
              <section className="rounded-xl border border-platinum bg-canvas p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  {vehicle && <VehiclePhoto mediaId={vehicle.coverId} make={vehicle.make} model={vehicle.model}
                    alt={`${vehicle.label} vehicle photograph`} sizes="112px" placeholderSize="sm"
                    className="aspect-[4/3] w-28 shrink-0 rounded-lg bg-white" />}
                  <div className="min-w-0 flex-1">
                    <p className="eyebrow">Your vehicle</p>
                    <p className="mt-1 font-display text-base font-semibold">{vehicle ? vehicle.label : "Choose a vehicle from our collection"}</p>
                    {vehicle && <p className="mt-1 text-xs text-slate">Stock reference: <span className="font-mono">{vehicle.stockNumber}</span></p>}
                    {!vehicle && <p className="mt-1 text-xs leading-5 text-slate">Select a listed vehicle {type === "quote" ? "to request a quotation." : "to send an enquiry."}</p>}
                  </div>
                </div>
                <div className="mt-4">
                  <Field label="Vehicle of interest">
                    {(id) => <Select id={id} name="vehicle_id" value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} className="h-11" required>
                      <option value="">{vehicleOptions.length ? "Select a vehicle" : "No vehicles are currently listed"}</option>
                      {vehicleOptions.map((item) => <option key={item.id} value={item.id}>{item.label} · {item.stockNumber}</option>)}
                    </Select>}
                  </Field>
                  <a href={routes.inventory} className="mt-2 inline-block text-xs font-semibold text-charcoal underline underline-offset-4">Explore the full collection</a>
                </div>
              </section>
            )}

            <section className="space-y-4">
              <SectionTitle>Your contact details</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Field label="Full name">
                  {(id) => <TextInput id={id} name="name" autoComplete="name" placeholder="Enter your full name" className="h-11" required aria-invalid={state.field === "name"} />}
                </Field>
                <Field label="Email address">
                  {(id) => <TextInput id={id} name="email" type="email" autoComplete="email" placeholder="you@example.com" className="h-11" required aria-invalid={state.field === "email"} />}
                </Field>
                <Field label="Phone / WhatsApp (optional)" className="sm:col-span-2 xl:col-span-1">
                  {(id) => <TextInput id={id} name="whatsapp" type="tel" autoComplete="tel" placeholder="Include country code" className="h-11" aria-invalid={state.field === "whatsapp"} />}
                </Field>
              </div>
            </section>

            {type === "sourcing" && (
              <>
                <section className="space-y-4 rounded-xl border border-platinum bg-[#f1f2f4] p-4 sm:p-5">
                  <SectionTitle>WHAT VEHICLE ARE YOU LOOKING FOR?</SectionTitle>
                  <p className="text-xs leading-5 text-slate">Share what you know. Our team can help with the rest.</p>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <VehicleReferenceFields values={references} prefix="sourcing_" homeLayout allowManual />
                    <Field label="Year or year range">
                      {(id) => <TextInput id={id} name="sourcing_year" placeholder="e.g. 2022–2024" className="h-11" maxLength={40} />}
                    </Field>
                    <Field label="Maximum budget">
                      {(id) => <TextInput id={id} name="sourcing_budget_max" inputMode="decimal" placeholder="Enter your budget" className="h-11" maxLength={30} aria-invalid={state.field === "sourcing_budget_max"} />}
                    </Field>
                    <Field label="Currency">
                      {(id) => <TextInput id={id} name="sourcing_budget_currency" placeholder="e.g. USD" className="h-11" maxLength={3} />}
                    </Field>
                    <Field label="Condition">
                      {(id) => <Select id={id} name="sourcing_condition" className="h-11" defaultValue="">
                        <option value="">Any condition</option>
                        {activeReferenceOptions(references, "condition").map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                        <option value="No preference">No preference</option>
                      </Select>}
                    </Field>
                  </div>
                  <p className="text-xs leading-5 text-slate">Choose Other for an unlisted make or model. If you enter a budget, include its currency.</p>
                </section>
                <section className="space-y-4">
                  <SectionTitle>Shipping destination <span className="text-xs font-normal text-slate">(optional)</span></SectionTitle>
                  <div className="grid gap-4 sm:grid-cols-2"><SourcingDestinationFields references={references} /></div>
                  <p className="rounded-lg bg-canvas px-4 py-3 text-xs leading-5 text-slate">Our team will confirm the available shipping arrangements for your destination.</p>
                </section>
                <details className="rounded-xl border border-platinum p-4 sm:p-5">
                  <summary className="cursor-pointer font-display text-sm font-semibold text-charcoal">Additional vehicle preferences <span className="font-normal text-slate">(optional)</span></summary>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <Field label="Variant or trim">{(id) => <TextInput id={id} name="sourcing_variant" placeholder="Variant or trim" className="h-11" maxLength={80} />}</Field>
                    <Field label="Body style">{(id) => <Select id={id} name="sourcing_body_style" className="h-11" defaultValue="">
                      <option value="">Select a body style</option>
                      {activeReferenceOptions(references, "body").map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                      <option value="No preference">No preference</option>
                    </Select>}</Field>
                    <Field label="Mileage preference">{(id) => <TextInput id={id} name="sourcing_mileage" placeholder="Mileage preference" className="h-11" maxLength={60} />}</Field>
                    <Field label="Colour preference">{(id) => <TextInput id={id} name="sourcing_color" placeholder="Colour preference" className="h-11" maxLength={100} />}</Field>
                    <Field label="Preferred timeframe">{(id) => <Select id={id} name="sourcing_timeframe" className="h-11" defaultValue="">
                      <option value="">Select a timeframe</option><option value="Flexible">Flexible</option><option value="As soon as possible">As soon as possible</option><option value="Within 1 to 3 months">Within 1 to 3 months</option><option value="Planning ahead">Planning ahead</option>
                    </Select>}</Field>
                  </div>
                </details>
              </>
            )}

            {type === "quote" && (
              <section className="space-y-4 rounded-xl border border-platinum bg-canvas p-4 sm:p-5">
                <SectionTitle>YOUR QUOTATION DETAILS</SectionTitle>
                <p className="text-xs leading-5 text-slate">Tell us where the vehicle is going so we can review your quotation request.</p>
                <QuotationDestinationFields destinations={destinations} destinationRates={destinationRates}
                  references={references} invalid={state.field === "destination"} compact />
              </section>
            )}

            <section className="space-y-4 border-t border-platinum pt-6">
              <SectionTitle>{type === "sourcing" ? "Additional details" : type === "quote" ? "Additional information" : "Your enquiry"}</SectionTitle>
              <div className={type === "general" ? "grid gap-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.5fr)]" : undefined}>
                {type === "general" && <Field label="Subject">
                  {(id) => <Select id={id} value={topic} onChange={(event) => setTopic(event.target.value)} className="h-11">
                    <option value="General enquiry">General enquiry</option><option value="Other">Other</option>
                  </Select>}
                </Field>}
                <Field label={type === "sourcing" || type === "quote" ? "Message (optional)" : "Message"}>
                  {(id) => <TextArea id={id} name="message" maxLength={2000}
                    required={type === "general" || type === "vehicle"} aria-invalid={state.field === "message"}
                    placeholder={type === "vehicle" ? "Ask about availability, specifications, condition or anything else you would like to know." : type === "sourcing" ? "Tell us anything else that would help us find your vehicle." : type === "quote" ? "Add any details that will help us prepare your quotation." : "Tell us more about your enquiry."}
                    className="min-h-28" />}
                </Field>
              </div>
            </section>
            {state.error && <p role="alert" className="rounded-lg bg-crimson/10 px-4 py-3 text-sm font-medium text-crimson">{state.error}</p>}
            <div className="flex flex-col gap-4 border-t border-platinum pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-sm text-xs leading-5 text-slate">Your information is only used to respond to your enquiry. We&apos;ll reply by email.</p>
              <button type="submit" disabled={pending || !ready || (isVehicle && !vehicleId)}
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-lg bg-crimson px-7 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-crimson-dark disabled:cursor-not-allowed disabled:opacity-50">
                {pending ? "Sending…" : type === "quote" ? "Request quotation" : type === "sourcing" ? "Submit vehicle request" : "Send enquiry"}
                <span aria-hidden>→</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
