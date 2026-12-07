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
      className="flex flex-col gap-5"
      noValidate
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="source_path" value={sourcePath} />
      <input type="hidden" name={STARTED_FIELD} value={startedAt ?? ""} />
      {vehicleId && <input type="hidden" name="vehicle_id" value={vehicleId} />}

      <Field label="Full name">
        {(id) => <TextInput id={id} name="name" placeholder="Full name" autoComplete="name" required aria-invalid={state.field === "name"} />}
      </Field>
      <Field label="Email address">
        {(id) => <TextInput id={id} name="email" type="email" placeholder="Email address" autoComplete="email" required aria-invalid={state.field === "email"} />}
      </Field>
      <Field
        label={preferred === "email" ? "Phone number (optional)" : "Phone or WhatsApp number (required)"}
        hint="With the country code, for example +1 425 324 4669."
      >
        {(id) => <TextInput id={id} name="whatsapp" type="tel" placeholder={preferred === "email" ? "Phone or WhatsApp (optional)" : "Phone or WhatsApp (required)"} autoComplete="tel" required={preferred !== "email"} aria-invalid={state.field === "whatsapp"} />}
      </Field>
      {(showSubject || kind === "enquiry") && (
        <Field label="Subject">
          {(id) => <TextInput id={id} name="subject" required maxLength={200} aria-invalid={state.field === "subject"} />}
        </Field>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="eyebrow mb-1.5">How should we reach you?</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["email", "Email"],
              ["whatsapp", "WhatsApp"],
              ["phone", "Phone"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`inline-flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-crimson ${
                preferred === value
                  ? "border-charcoal bg-charcoal text-white"
                  : "border-silver bg-white text-charcoal hover:border-charcoal"
              }`}
            >
              <input type="radio" name="preferred" value={value} checked={preferred === value} onChange={() => setPreferred(value)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "quote_request" && (
        <QuotationDestinationFields destinations={destinations} destinationRates={destinationRates}
          references={references} initialDestination={initialDestination} invalid={state.field === "destination"} />
      )}

      <Field label={kind === "enquiry" ? "Message" : "Anything we should know? (optional)"}>
        {(id) => (
          <TextArea
            id={id}
            name="message"
            placeholder="Message"
            required={kind === "enquiry"}
            maxLength={2000}
            aria-invalid={state.field === "message"}
          />
        )}
      </Field>

      {state.error && (
        <p role="alert" className="rounded-panel bg-crimson/10 px-4 py-3 text-sm font-medium text-crimson">
          {state.error}
        </p>
      )}

      <div>
        <PillButton type="submit" variant={kind === "quote_request" ? "primary" : "dark"} disabled={pending || !ready}>
          {pending ? "Sending…" : COPY[kind].submit}
        </PillButton>
      </div>
      <p className="text-xs text-slate">
        {`${kind === "enquiry" ? "Name, email, subject and message" : kind === "quote_request" ? "Name, email and destination" : "Name and email"} are required. Phone is required when you choose phone or WhatsApp. We use these details only to reply to you.`}
      </p>
    </form>
  );
}