"use client";

import { useActionState, useTransition } from "react";
import { PillButton } from "@/components/ui/Button";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { DestinationReferenceFields } from "@/components/portal/DestinationReferenceFields";
import { addDestinationRate, deleteDestinationRate, updateDestination } from "@/lib/destination-actions";
import type { Destination, DestinationRate, FormReferenceValue } from "@/lib/db/types";
import { SHIPPING_METHOD_OPTIONS } from "@/lib/destinations";
import { formatDate, formatMoney } from "@/lib/format";
import { DESTINATION_STATUS_LABEL } from "@/lib/quotes";

function Message({ state }: { state: { ok?: string; error?: string } }) {
  if (state.error) return <p className="text-sm text-crimson" role="alert">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-success" role="status">{state.ok}</p>;
  return null;
}

function dollars(cents: number) {
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

export function DestinationDetailsForm({ destination, canSetStatus, references }: { destination: Destination; canSetStatus: boolean; references: FormReferenceValue[] }) {
  const [state, action, pending] = useActionState(updateDestination.bind(null, destination.id), {});
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <DestinationReferenceFields values={references} initialCountry={destination.country} initialPort={destination.port}
          initialCountryManual={destination.country_manual} initialPortManual={destination.port_manual} />
      </div>
      {canSetStatus ? (
        <Field label="Status">
          {(id) => (
            <Select id={id} name="status" defaultValue={destination.status}>
              {Object.entries(DESTINATION_STATUS_LABEL).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : (
        <p className="text-sm text-slate">
          Status: <span className="font-medium text-charcoal">{DESTINATION_STATUS_LABEL[destination.status]}</span>. Only the CEO opens or closes a
          destination.
        </p>
      )}
      <Field label="Shipping methods (staff)" hint="For example Container or RoRo. This is not shown to buyers as a promise.">
        {(id) => <TextInput id={id} name="methods" defaultValue={destination.methods ?? ""} maxLength={200} />}
      </Field>
      <Field label="Transit range (staff)" hint="As last confirmed. Never shown as a legal fact on the website.">
        {(id) => <TextInput id={id} name="transit_range" defaultValue={destination.transit_range ?? ""} maxLength={120} />}
      </Field>
      <Field label="Documents note (staff)" hint="Reminders only. Never state another country's duty or age limit as fact.">
        {(id) => <TextInput id={id} name="documents_note" defaultValue={destination.documents_note ?? ""} maxLength={500} />}
      </Field>
      <Field label="Internal notes">{(id) => <TextInput id={id} name="notes" defaultValue={destination.notes ?? ""} maxLength={500} />}</Field>
      {destination.rules_confirmed_on && (
        <p className="text-xs text-slate">Rules as last confirmed {formatDate(destination.rules_confirmed_on)}.</p>
      )}
      <PillButton type="submit" variant="dark" disabled={pending}>
        Save destination
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function AddRateForm({ destinationId }: { destinationId: string }) {
  const [state, action, pending] = useActionState(addDestinationRate.bind(null, destinationId), {});
  return (
    <form action={action} key={state.ok} className="grid gap-4">
      <Field label="Method">
        {(id) => (
          <Select id={id} name="method" defaultValue="Container">
            {SHIPPING_METHOD_OPTIONS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Low estimate (USD)">{(id) => <TextInput id={id} name="low" inputMode="decimal" required />}</Field>
        <Field label="High estimate (USD)">{(id) => <TextInput id={id} name="high" inputMode="decimal" required />}</Field>
        <Field label="Valid from">{(id) => <TextInput id={id} name="valid_from" type="date" required />}</Field>
        <Field label="Valid until">{(id) => <TextInput id={id} name="valid_until" type="date" />}</Field>
        <Field label="Transit days (min)">{(id) => <TextInput id={id} name="transit_min_days" inputMode="numeric" />}</Field>
        <Field label="Transit days (max)">{(id) => <TextInput id={id} name="transit_max_days" inputMode="numeric" />}</Field>
      </div>
      <Field label="Staff notes (not public)">{(id) => <TextInput id={id} name="notes" maxLength={500} />}</Field>
      <p className="text-xs text-slate">
        The website shows this figure only while the destination is Open and today falls inside the validity dates. Otherwise it shows
        &ldquo;We will confirm&rdquo;.
      </p>
      <PillButton type="submit" variant="dark" disabled={pending}>
        Add rate
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function RateList({
  destinationId,
  rates,
  canEdit,
}: {
  destinationId: string;
  rates: DestinationRate[];
  canEdit: boolean;
}) {
  const [pending, start] = useTransition();
  if (rates.length === 0) {
    return <p className="text-sm text-slate">No dated rates yet. Until one is current and the port is Open, the website says &ldquo;We will confirm&rdquo;.</p>;
  }
  return (
    <ul className="divide-y divide-platinum border-t border-charcoal">
      {rates.map((rate) => (
        <li key={rate.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
          <div>
            <p className="font-medium">
              {rate.method}: {formatMoney({ cents: rate.low_cents, currency: "USD" })} – {formatMoney({ cents: rate.high_cents, currency: "USD" })}
            </p>
            <p className="text-sm text-slate">
              {formatDate(rate.valid_from)}
              {rate.valid_until ? ` – ${formatDate(rate.valid_until)}` : " onwards"}
              {rate.transit_min_days != null
                ? ` · ${rate.transit_min_days}${rate.transit_max_days != null ? `–${rate.transit_max_days}` : ""} days`
                : ""}
            </p>
            {rate.notes && <p className="text-xs text-slate">{rate.notes}</p>}
            <p className="text-xs text-slate">Recorded as {dollars(rate.low_cents)}–{dollars(rate.high_cents)} USD.</p>
          </div>
          {canEdit && (
            <PillButton
              type="button"
              variant="outline"
              size="sm"
              arrow={false}
              disabled={pending}
              onClick={() => start(() => { void deleteDestinationRate(rate.id, destinationId); })}
            >
              Remove
            </PillButton>
          )}
        </li>
      ))}
    </ul>
  );
}
