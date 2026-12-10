"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { PillButton } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { QuotationDestinationFields } from "@/components/enquiry/QuotationDestinationFields";
import { HomeEnquiryForm, type HomeVehicleOption } from "@/components/enquiry/HomeEnquiryForm";
import type { EnquiryKind, FormReferenceValue, PublicDestination, PublicDestinationRate } from "@/lib/db/types";
import { submitEnquiry, type EnquiryState } from "@/lib/enquiry-actions";
import { MIN_FILL_MS, STARTED_FIELD } from "@/lib/enquiries";

const COPY: Record<EnquiryKind, { submit: string; done: string; detail: string }> = {
  quote_request: {
    submit: "Request a quotation",
    done: "Your request is with us.",
    detail: "A member of the team will prepare a quotation with shipping to your port. Nothing is sent automatically, and there is nothing to pay now.",
  },
  information: {
    submit: "Send me the details",
    done: "The details are on their way.",
    detail: "We will email you the details of this vehicle. There is no deadline and nobody will push you to decide.",
  },
  enquiry: {
    submit: "Send message",
    done: "Your message is with us.",
    detail: "A member of the team will reply to you in the way you chose.",
  },
};

type Props = {
  kind: EnquiryKind;
  vehicleId?: string;
  destinations?: PublicDestination[];
  destinationRates?: PublicDestinationRate[];
  sourcePath: string;
  initialDestination?: string;
  showSubject?: boolean;
  homeLayout?: boolean;
  contactLayout?: boolean;
  vehicleOptions?: HomeVehicleOption[];
  references?: FormReferenceValue[];
};

export function EnquiryForm(props: Props) {
  if (props.homeLayout) {
    return <HomeEnquiryForm sourcePath={props.sourcePath} vehicleOptions={props.vehicleOptions ?? []}
      references={props.references ?? []} destinations={props.destinations ?? []} destinationRates={props.destinationRates ?? []} />;
  }
  return <StandardEnquiryForm {...props} />;
}

function StandardEnquiryForm({
  kind,
  vehicleId,
  destinations = [],
  destinationRates = [],
  sourcePath,
  initialDestination,
  showSubject = false,
  contactLayout = false,
  references = [],
}: Props) {
  const [state, action, pending] = useActionState<EnquiryState, FormData>(submitEnquiry, {});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [preferred, setPreferred] = useState("email");
  useEffect(() => {
    const startedTimer = window.setTimeout(() => setStartedAt(Date.now()), 0);
    const readyTimer = window.setTimeout(() => setReady(true), MIN_FILL_MS);
    return () => {
      window.clearTimeout(startedTimer);
      window.clearTimeout(readyTimer);
    };
  }, []);
  useEffect(() => {
    if (!state.field || !formRef.current) return;
    if (state.field === "destination") return;
    const field = formRef.current.querySelector<HTMLElement>(`[name="${state.field}"]`);
    field?.focus();
  }, [state.field]);

  if (state.done) {
    // React resets uncontrolled fields after a resolved action, including validation errors.
    return (
      <div role="status" className="rounded-card bg-platinum p-6">
        <p className="font-display text-xl font-semibold">{COPY[kind].done}</p>
        {state.reference && (
          <p className="mt-3 text-sm text-slate">
            Your reference is <span className="font-mono font-medium text-charcoal">{state.reference}</span>. Keep it for any reply.
          </p>
        )}
        <p className="mt-3 text-sm text-charcoal">
          {COPY[kind].detail}
        </p>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      action={action}
      onReset={(event) => event.preventDefault()}
      className={contactLayout
        ? "contact-enquiry-form grid grid-cols-1 gap-x-6 gap-y-3.5 md:grid-cols-2"
        : "flex flex-col gap-5"}
      noValidate
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="source_path" value={sourcePath} />
      <input type="hidden" name={STARTED_FIELD} value={startedAt ?? ""} />
      {vehicleId && <input type="hidden" name="vehicle_id" value={vehicleId} />}

      <Field label={contactLayout ? "Full name *" : "Full name"} className={contactLayout ? "md:col-span-2" : undefined}>
        {(id) => <TextInput id={id} name="name" placeholder={contactLayout ? "e.g. John Smith" : "Full name"} autoComplete="name" required aria-invalid={state.field === "name"} />}
      </Field>
      <Field label={contactLayout ? "Email address *" : "Email address"} className={contactLayout ? "md:col-span-2" : undefined}>
        {(id) => <TextInput id={id} name="email" type="email" placeholder={contactLayout ? "e.g. john@domain.com" : "Email address"} autoComplete="email" required aria-invalid={state.field === "email"} />}
      </Field>
      <Field
        label={contactLayout
          ? preferred === "email" ? "Phone number (optional) *" : "Phone or WhatsApp number (required) *"
          : preferred === "email" ? "Phone number (optional)" : "Phone or WhatsApp number (required)"}
        hint="With the country code, for example +1 425 324 4669."
        className={contactLayout ? "md:col-span-1" : undefined}
      >
        {(id) => <TextInput id={id} name="whatsapp" type="tel" placeholder={contactLayout ? "e.g. +1 425 324 4669" : preferred === "email" ? "Phone or WhatsApp (optional)" : "Phone or WhatsApp (required)"} autoComplete="tel" required={preferred !== "email"} aria-invalid={state.field === "whatsapp"} />}
      </Field>
      {(showSubject || kind === "enquiry") && (
        <Field label={contactLayout ? "Subject *" : "Subject"} className={contactLayout ? "md:col-span-1" : undefined}>
          {(id) => <TextInput id={id} name="subject" placeholder={contactLayout ? "How can we help?" : undefined} required maxLength={200} aria-invalid={state.field === "subject"} />}
        </Field>
      )}
      <fieldset className={`flex flex-col gap-2 ${contactLayout ? "contact-preferred md:col-span-2" : ""}`}>
        <legend className={contactLayout ? "sr-only" : "eyebrow mb-1.5"}>How should we reach you?</legend>
        <div className={contactLayout ? "grid grid-cols-3 gap-2" : "flex flex-wrap gap-2"}>
          {(
            [
              ["email", "Email"],
              ["whatsapp", "WhatsApp"],
              ["phone", "Phone"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={contactLayout
                ? `inline-flex h-9 min-w-0 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 text-[13px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-crimson ${
                  preferred === value ? "border-crimson bg-[#fff4f5] text-crimson" : "border-[#dfe2e7] bg-white text-charcoal hover:border-charcoal"
                }`
                : `inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-crimson ${
                  preferred === value ? "border-charcoal bg-charcoal text-white" : "border-silver bg-white text-charcoal hover:border-charcoal"
                }`}
            >
              <input type="radio" name="preferred" value={value} checked={preferred === value} onChange={() => setPreferred(value)} className="sr-only" />
              {contactLayout && <PreferenceIcon preference={value} />}
              <span className="truncate">{label}</span>
              {contactLayout && preferred === value && (
                <span aria-hidden className="ml-auto grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-crimson text-white">
                  <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="2.4">
                    <path d="m3 8 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "quote_request" && (
        <QuotationDestinationFields destinations={destinations} destinationRates={destinationRates}
          references={references} initialDestination={initialDestination} invalid={state.field === "destination"} />
      )}

      <Field label={contactLayout && kind === "enquiry" ? "Message *" : kind === "enquiry" ? "Message" : "Anything we should know? (optional)"} className={contactLayout ? "md:col-span-2" : undefined}>
        {(id) => (
          <TextArea
            id={id}
            name="message"
            placeholder={contactLayout ? "Your message here..." : "Message"}
            required={kind === "enquiry"}
            maxLength={2000}
            aria-invalid={state.field === "message"}
          />
        )}
      </Field>

      {state.error && (
        <p role="alert" className={`rounded-panel bg-crimson/10 px-4 py-3 text-sm font-medium text-crimson ${contactLayout ? "md:col-span-2" : ""}`}>
          {state.error}
        </p>
      )}

      {contactLayout && (
        <p className="text-xs leading-[14px] text-charcoal md:col-span-2">
          Name, email, subject and message are required. Phone is required when you choose phone or WhatsApp. We use these details only to reply.
        </p>
      )}
      <div className={contactLayout ? "flex justify-center md:col-span-2" : undefined}>
        <PillButton type="submit" variant={kind === "quote_request" || contactLayout ? "primary" : "dark"}
          size={contactLayout ? "sm" : "md"} arrow={!contactLayout}
          className={contactLayout ? "h-[38px] w-full max-w-[324px] justify-center px-5 text-sm" : undefined} disabled={pending || !ready}>
          {pending ? "Sending…" : COPY[kind].submit}
        </PillButton>
      </div>
      {!contactLayout && <p className="text-xs text-slate">
        {`${kind === "enquiry" ? "Name, email, subject and message" : kind === "quote_request" ? "Name, email and destination" : "Name and email"} are required. Phone is required when you choose phone or WhatsApp. We use these details only to reply to you.`}
      </p>}
    </form>
  );
}

function PreferenceIcon({ preference }: { preference: "email" | "whatsapp" | "phone" }) {
  if (preference === "whatsapp") {
    return (
      <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5Z" strokeLinejoin="round" />
        <path d="M9 8.5c.3 2.2 2.3 4.2 4.5 4.5l1-1 1.5.8-.2 1.4c-.2.5-.8.8-1.3.8-3.6-.4-6.5-3.3-6.9-6.9 0-.5.3-1.1.8-1.3l1.4-.2.8 1.5-1 1Z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (preference === "phone") {
    return (
      <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="currentColor">
        <path d="M5.2 2.5 8 2l1.2 3.2-1.8 1.5a12 12 0 0 0 5.9 5.9l1.5-1.8L18 12l-.5 2.8a2 2 0 0 1-2.2 1.6A14 14 0 0 1 3.6 4.7a2 2 0 0 1 1.6-2.2Z" />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="2.5" y="4" width="15" height="12" rx="1.5" />
      <path d="m3 5 7 5.5L17 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}