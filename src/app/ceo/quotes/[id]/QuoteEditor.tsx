"use client";

import { useActionState, useState, useTransition } from "react";
import { PillButton } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import type { ActionState } from "@/app/ceo/actions";
import { formatMoney } from "@/lib/format";
import {
  addLine,
  addLocalCharge,
  newQuoteVersion,
  previewQuote,
  recordAcceptance,
  recordDeclined,
  removeLine,
  removeLocalCharge,
  requestDiscount,
  retryQuoteEmail,
  saveQuote,
  sendQuote,
  updateLine,
  updateLocalCharge,
} from "@/app/ceo/quotes/actions";
import type { Destination, Quote, QuoteLine, QuoteLocalCharge } from "@/lib/db/types";
import { ACCEPTANCE_METHOD_LABEL, EDITABLE_LINE_KINDS, formatPercent, LINE_KIND_LABEL } from "@/lib/quotes";

function Message({ state }: { state: ActionState }) {
  if (state.error) return <p className="text-sm text-crimson" role="alert">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-success" role="status">{state.ok}</p>;
  return null;
}

function dollars(cents: number | null) {
  return cents === null ? "" : formatMoney({ cents, currency: "USD" }, { cents: true }).replace(/^\$/, "").replace(/\.00$/, "");
}

function lineAmount(cents: number, discounted = false) {
  const amount = formatMoney({ cents, currency: "USD" }, { cents: true });
  return discounted ? `−${amount}` : amount;
}

const quoteLineGrid =
  "grid min-w-[440px] grid-cols-[minmax(160px,1.8fr)_minmax(78px,0.85fr)_minmax(88px,1fr)_40px] items-center gap-2";

export function HeaderForm({
  quote,
  destinations,
  formId,
  showSaveButton = true,
}: {
  quote: Quote;
  destinations: Destination[];
  formId?: string;
  showSaveButton?: boolean;
}) {
  const [state, action, pending] = useActionState(saveQuote.bind(null, quote.id), {});
  const [destination, setDestination] = useState(quote.destination_id ?? "");
  const [country, setCountry] = useState(destinations.find((d) => d.id === quote.destination_id)?.country ?? "");
  const chosen = destinations.find((d) => d.id === destination);
  const countries = [...new Set(destinations.map((d) => d.country))];
  const ports = destinations.filter((d) => d.country === country);
  return (
    <form id={formId} action={action} className="grid gap-3 md:grid-cols-3">
      <Field label="Country">
        {(id) => (
          <div className="relative">
            <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-charcoal" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
            </svg>
            <Select
              id={id}
              className="h-9 pl-9 text-xs"
              value={country}
              onChange={(e) => {
                const nextCountry = e.target.value;
                const nextDestination = destinations.find((d) => d.country === nextCountry && d.status !== "not_served");
                setCountry(nextCountry);
                setDestination(nextDestination?.id ?? "");
              }}
            >
              <option value="">Choose a country</option>
              {countries.map((value) => <option key={value} value={value}>{value}</option>)}
            </Select>
          </div>
        )}
      </Field>
      <Field label="Port">
        {(id) => (
          <div className="relative">
            <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-charcoal" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z" /><circle cx="12" cy="9" r="2" />
            </svg>
            <Select id={id} name="destination_id" className="h-9 pl-9 text-xs" value={destination} onChange={(e) => setDestination(e.target.value)}>
              <option value="">Choose a port</option>
              {ports.map((d) => (
                <option key={d.id} value={d.id} disabled={d.status === "not_served"}>
                  {d.port}
                </option>
              ))}
            </Select>
          </div>
        )}
      </Field>
      <Field label="Shipping Method">
        {(id) => (
          <Select id={id} name="shipping_method" className="h-9 text-xs" defaultValue={quote.shipping_method ?? ""}>
            <option value="">To confirm</option>
            <option value="container">Container</option>
            <option value="roro">Roll-On/Roll-Off</option>
          </Select>
        )}
      </Field>
      {chosen?.status === "confirm_each_time" && (
        <label className="flex items-start gap-3 rounded-md border border-amber-text/30 bg-amber-bg p-3 text-sm md:col-span-3">
          <input
            type="checkbox"
            name="destination_confirmed"
            defaultChecked={Boolean(quote.destination_confirmed_at) && destination === quote.destination_id}
            className="mt-0.5 h-4 w-4 accent-crimson"
          />
          <span>
            <span className="font-semibold">I have confirmed shipping to {chosen.port} for this quotation.</span>
            <span className="block text-slate">This port is set to Confirm each time. Your name and the time are recorded.</span>
          </span>
        </label>
      )}
      <details className="rounded-md border border-platinum bg-[#fafbfc] px-3 py-2 md:col-span-3">
        <summary className="cursor-pointer text-xs font-semibold">Validity and customer notes</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Valid until">
            {(id) => <TextInput id={id} name="valid_until" type="date" defaultValue={quote.valid_until} />}
          </Field>
          <div className="hidden sm:block" />
          <Field label="Not included" className="sm:col-span-2">
            {(id) => <TextArea id={id} name="not_included" defaultValue={quote.not_included} maxLength={1000} />}
          </Field>
          <Field label="Note to the customer (optional)" className="sm:col-span-2">
            {(id) => <TextArea id={id} name="customer_note" defaultValue={quote.customer_note ?? ""} maxLength={1000} />}
          </Field>
        </div>
      </details>
      {showSaveButton && (
        <div className="flex flex-wrap items-center gap-4 md:col-span-3">
          <PillButton type="submit" variant="dark" disabled={pending}>Save</PillButton>
          <span className="text-sm text-slate">Saving never sends anything.</span>
        </div>
      )}
      <div className="md:col-span-3">
        <Message state={state} />
      </div>
    </form>
  );
}

function KindSelect({
  defaultValue,
  className,
  value,
  onChange,
}: {
  defaultValue?: string;
  className?: string;
  value?: string;
  onChange?: (value: QuoteLine["kind"]) => void;
}) {
  return (
    <Select
      name="kind"
      aria-label="Line type"
      className={className}
      {...(value === undefined ? { defaultValue: defaultValue ?? "raptors_fee" } : { value })}
      onChange={(event) => onChange?.(event.target.value as QuoteLine["kind"])}
    >
      {EDITABLE_LINE_KINDS.map((k) => (
        <option key={k} value={k}>
          {LINE_KIND_LABEL[k]}
        </option>
      ))}
    </Select>
  );
}

export function LineRow({
  quoteId,
  line,
  editable,
  calculatedAmountCents = line.amount_cents,
}: {
  quoteId: string;
  line: QuoteLine;
  editable: boolean;
  calculatedAmountCents?: number;
}) {
  const [state, action, pending] = useActionState(updateLine.bind(null, quoteId, line.id), {});
  const [removing, startRemove] = useTransition();
  const [removeState, setRemoveState] = useState<ActionState>({});
  const [kind, setKind] = useState(line.kind);
  const [discountMode, setDiscountMode] = useState(line.discount_percent_basis_points === null ? "fixed" : "percentage");
  const percentageLabel = line.discount_percent_basis_points === null ? null : formatPercent(line.discount_percent_basis_points);
  const description = line.kind === "vehicle" ? "Vehicle Price" : line.label;
  if (!editable || line.kind === "vehicle") {
    return (
      <div role="row" className={`${quoteLineGrid} border-b border-platinum px-2 py-1.5 text-[11px] sm:text-xs`}>
        <span role="cell">{description}</span>
        <span role="cell" className="text-right tabular">
          {line.kind === "discount"
            ? percentageLabel ?? lineAmount(line.unit_price_cents)
            : lineAmount(line.unit_price_cents)}
        </span>
        <span role="cell" className="text-right font-semibold tabular">{lineAmount(calculatedAmountCents, line.kind === "discount")}</span>
        <span role="cell" className="flex justify-center">
          <button type="button" disabled aria-label={`${line.label}: editing unavailable`} title="Issued quote lines cannot be changed" className="text-crimson/50 disabled:cursor-not-allowed">
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 6h12M8 6V4h4v2m3 0-.8 10H5.8L5 6m3 3v4m4-4v4" />
            </svg>
          </button>
        </span>
      </div>
    );
  }
  return (
    <form action={action} role="row" className={`${quoteLineGrid} border-b border-platinum px-2 py-1.5`}>
      <div role="cell" className="flex min-w-0 items-center gap-1">
        <KindSelect className="h-7 w-[108px] shrink-0 px-1 text-[10px]" value={kind} onChange={setKind} />
        <TextInput name="label" aria-label="Description" defaultValue={line.label} maxLength={120} className="h-7 min-w-0 px-1 text-xs" />
      </div>
      <input type="hidden" name="quantity" value={kind === "discount" ? 1 : line.kind === "discount" ? 1 : line.quantity} />
      {kind === "discount" ? (
        <div role="cell" className="flex min-w-0 items-center gap-1">
          <Select
            name="discount_mode"
            aria-label="Discount type"
            className="h-7 w-[66px] shrink-0 px-1 text-[10px]"
            value={discountMode}
            onChange={(event) => setDiscountMode(event.target.value)}
          >
            <option value="fixed">Fixed</option>
            <option value="percentage">%</option>
          </Select>
          {discountMode === "percentage" ? (
            <TextInput
              name="discount_percentage"
              aria-label="Discount percentage"
              inputMode="decimal"
              defaultValue={line.discount_percent_basis_points === null ? "" : (line.discount_percent_basis_points / 100).toFixed(2).replace(/\.?0+$/, "")}
              placeholder="5"
              className="h-7 min-w-0 flex-1 px-1 text-right text-xs tabular"
            />
          ) : (
            <TextInput
              name="amount"
              aria-label="Fixed discount in dollars"
              inputMode="decimal"
              defaultValue={dollars(calculatedAmountCents)}
              className="h-7 min-w-0 flex-1 px-1 text-right text-xs tabular"
            />
          )}
        </div>
      ) : (
        <TextInput
          role="cell"
          name="unit_price"
          aria-label="Unit price in dollars"
          inputMode="decimal"
          defaultValue={dollars(line.unit_price_cents)}
          className="h-7 px-1 text-right text-xs tabular"
        />
      )}
      <span role="cell" className="text-right text-xs font-semibold tabular">{lineAmount(calculatedAmountCents, line.kind === "discount")}</span>
      <div role="cell" className="flex items-center justify-center gap-1">
        <PillButton type="submit" variant="outline" size="sm" arrow={false} disabled={pending} aria-label="Save line" title="Save line" className="h-7 w-7 p-0">
          <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 3h10l3 3v11H3V3zM6 3v5h8V3M6 17v-6h8v6" />
          </svg>
        </PillButton>
        <PillButton
          variant="ghost"
          size="sm"
          arrow={false}
          disabled={removing}
          aria-label="Remove line"
          title="Remove line"
          className="h-7 w-7 p-0 text-crimson"
          onClick={() => startRemove(async () => setRemoveState(await removeLine(quoteId, line.id)))}
        >
          <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 6h12M8 6V4h4v2m3 0-.8 10H5.8L5 6m3 3v4m4-4v4" />
          </svg>
        </PillButton>
      </div>
      <div role="cell" className="col-span-full">
        <Message state={removeState.error ? removeState : state} />
      </div>
    </form>
  );
}

export function AddLineForm({ quoteId, position }: { quoteId: string; position: number }) {
  const [state, action, pending] = useActionState(addLine.bind(null, quoteId), {});
  const [kind, setKind] = useState("raptors_fee");
  const [discountMode, setDiscountMode] = useState("fixed");
  return (
    <details className="relative shrink-0">
      <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md bg-crimson px-2.5 text-xs font-semibold text-white hover:bg-crimson-dark [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="text-base leading-none">+</span>
        Add Fee Line
      </summary>
      <form id="add-fee-line" action={action} key={state.ok ? position : undefined} className={`absolute right-0 top-full z-30 mt-1 grid w-[min(90vw,760px)] gap-2 rounded-md border border-platinum bg-white p-3 shadow-xl ${kind === "discount" ? "md:grid-cols-[150px_minmax(140px,1fr)_80px_130px_auto]" : "md:grid-cols-[150px_minmax(140px,1fr)_minmax(120px,1fr)_auto]"}`}>
        <input type="hidden" name="position" value={position} />
        <input type="hidden" name="quantity" value="1" />
        <KindSelect value={kind} onChange={setKind} />
        <TextInput name="label" aria-label="New line description" placeholder="Description (optional)" maxLength={120} />
        {kind === "discount" ? (
          <>
            <Select name="discount_mode" aria-label="Discount type" value={discountMode} onChange={(event) => setDiscountMode(event.target.value)}>
              <option value="fixed">Fixed USD</option>
              <option value="percentage">Percent</option>
            </Select>
            {discountMode === "percentage" ? (
              <TextInput name="discount_percentage" aria-label="Discount percentage" inputMode="decimal" placeholder="5" required />
            ) : (
              <TextInput name="amount" aria-label="Fixed discount in dollars" inputMode="decimal" placeholder="0.00" className="text-right tabular" required />
            )}
          </>
        ) : (
          <>
            <TextInput name="unit_price" aria-label="Unit price in dollars" inputMode="decimal" placeholder="0.00" className="text-right tabular" required />
          </>
        )}
        <PillButton type="submit" variant="dark" size="sm" disabled={pending}>Add line</PillButton>
        <div className="md:col-span-full">
          <Message state={state} />
        </div>
      </form>
    </details>
  );
}

export function LocalRow({ quoteId, charge, editable }: { quoteId: string; charge: QuoteLocalCharge; editable: boolean }) {
  const [state, action, pending] = useActionState(updateLocalCharge.bind(null, quoteId, charge.id), {});
  const [removing, startRemove] = useTransition();
  const [removeState, setRemoveState] = useState<ActionState>({});
  if (!editable) {
    return (
      <div className="flex items-baseline justify-between gap-4 border-b border-platinum py-3">
        <span>
          {charge.label}
          {charge.note && <span className="block text-xs text-slate">{charge.note}</span>}
        </span>
        <span className="tabular text-slate">{charge.estimate_cents === null ? "To confirm" : `about $${dollars(charge.estimate_cents)}`}</span>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-2 border-b border-platinum py-3 md:grid-cols-[1fr_130px_1fr_auto]">
      <TextInput name="label" aria-label="Charge" defaultValue={charge.label} maxLength={120} />
      <TextInput name="estimate" aria-label="Estimate in dollars" inputMode="decimal" defaultValue={dollars(charge.estimate_cents)} placeholder="Unknown" className="text-right tabular" />
      <TextInput name="note" aria-label="Note" defaultValue={charge.note ?? ""} maxLength={300} />
      <div className="flex items-center gap-2">
        <PillButton type="submit" variant="outline" size="sm" arrow={false} disabled={pending}>
          Save
        </PillButton>
        <PillButton
          variant="ghost"
          size="sm"
          arrow={false}
          disabled={removing}
          onClick={() => startRemove(async () => setRemoveState(await removeLocalCharge(quoteId, charge.id)))}
        >
          Remove
        </PillButton>
      </div>
      <div className="md:col-span-4">
        <Message state={removeState.error ? removeState : state} />
      </div>
    </form>
  );
}

export function AddLocalForm({ quoteId, position }: { quoteId: string; position: number }) {
  const [state, action, pending] = useActionState(addLocalCharge.bind(null, quoteId), {});
  return (
    <form action={action} key={state.ok ? position : undefined} className="grid gap-2 pt-4 md:grid-cols-[1fr_130px_1fr_auto]">
      <input type="hidden" name="position" value={position} />
      <TextInput name="label" aria-label="New local charge" placeholder="Import duty, port fees, clearing agent…" maxLength={120} required />
      <TextInput name="estimate" aria-label="New local estimate in dollars" inputMode="decimal" placeholder="Unknown" className="text-right tabular" />
      <TextInput name="note" aria-label="New local charge note" placeholder="Note (optional)" maxLength={300} />
      <PillButton type="submit" variant="dark" size="sm" disabled={pending}>
        Add
      </PillButton>
      <div className="md:col-span-4">
        <Message state={state} />
      </div>
    </form>
  );
}

function useButtonAction(fn: () => Promise<ActionState>) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>({});
  return { pending, state, run: () => start(async () => setState(await fn())) };
}

export function PreviewQuoteAction({ quoteId, canPreview }: { quoteId: string; canPreview: boolean }) {
  const preview = useButtonAction(() => previewQuote(quoteId));
  return (
    <div className="grid gap-1">
      <PillButton variant="outline" size="sm" onClick={preview.run} disabled={!canPreview || preview.pending}>
        {preview.pending ? "Preparing preview…" : "Preview quotation"}
      </PillButton>
      <Message state={preview.state} />
    </div>
  );
}

export function DiscountApprovalAction({ quoteId }: { quoteId: string }) {
  const discount = useButtonAction(() => requestDiscount(quoteId));
  return (
    <div className="grid gap-1">
      <PillButton variant="outline" size="sm" onClick={discount.run} disabled={discount.pending}>
        Ask the CEO to approve the discount
      </PillButton>
      <Message state={discount.state} />
    </div>
  );
}

export function DraftActions({
  quoteId,
  canPreview,
  canSend,
  sendTo,
  needsDiscountApproval,
  sendBlocked,
  compact = false,
  showMore = true,
}: {
  quoteId: string;
  canPreview: boolean;
  canSend: boolean;
  sendTo: string;
  needsDiscountApproval: boolean;
  sendBlocked: string | null;
  compact?: boolean;
  showMore?: boolean;
}) {
  const preview = useButtonAction(() => previewQuote(quoteId));
  const send = useButtonAction(() => sendQuote(quoteId));
  const discount = useButtonAction(() => requestDiscount(quoteId));
  const [confirming, setConfirming] = useState(false);
  return (
    <div className={compact ? "grid gap-2" : "grid gap-3"}>
      <div className="flex flex-wrap items-center gap-3">
        {compact && !confirming && (
          <PillButton variant="primary" size="sm" arrow={false} className="h-9 rounded-md px-2.5 pr-2.5 text-xs" onClick={() => setConfirming(true)} disabled={!canSend || Boolean(sendBlocked)}>
            <svg aria-hidden viewBox="0 0 20 20" className="mr-1 inline-block h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="m2 3 16 7-16 7 3-7zM5 10h13" />
            </svg>
            Send Quotation
          </PillButton>
        )}
        {compact && showMore ? (
          <details className="relative">
            <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-[#cfd3d8] bg-white px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              More <span aria-hidden className="text-xs">⌄</span>
            </summary>
            <div className="absolute right-0 top-full z-30 mt-1 grid min-w-48 gap-1 rounded-md border border-platinum bg-white p-2 text-charcoal shadow-lg">
              <PillButton variant="outline" size="sm" onClick={preview.run} disabled={!canPreview || preview.pending}>
                {preview.pending ? "Preparing preview…" : "Preview"}
              </PillButton>
              {needsDiscountApproval && (
                <PillButton variant="outline" size="sm" onClick={discount.run} disabled={discount.pending}>
                  Ask the CEO to approve the discount
                </PillButton>
              )}
            </div>
          </details>
        ) : compact ? null : (
          <>
            <PillButton variant="dark" onClick={preview.run} disabled={!canPreview || preview.pending}>
              {preview.pending ? "Preparing preview…" : "Preview"}
            </PillButton>
            {needsDiscountApproval && (
              <PillButton variant="outline" onClick={discount.run} disabled={discount.pending}>
                Ask the CEO to approve the discount
              </PillButton>
            )}
          </>
        )}
        {!compact && !confirming && (
          <PillButton variant="primary" onClick={() => setConfirming(true)} disabled={!canSend || Boolean(sendBlocked)}>
            Send to customer
          </PillButton>
        )}
      </div>
      {sendBlocked && <p className={compact ? "max-w-56 text-xs text-slate" : "text-sm text-slate"}>{sendBlocked}</p>}
      {!canSend && !sendBlocked && <p className={compact ? "text-xs text-slate" : "text-sm text-slate"}>Preview the current version to enable Send.</p>}
      {confirming && (
        <div role="alertdialog" aria-label="Confirm sending" className="rounded-panel border border-charcoal p-4">
          <p className="font-semibold">Send this quotation to {sendTo}?</p>
          <p className="mt-1 text-sm text-slate">It gets its number, the PDF is stored and cannot change, and the email goes now.</p>
          <div className="mt-3 flex gap-3">
            <PillButton
              variant="primary"
              disabled={send.pending}
              onClick={() => {
                send.run();
                setConfirming(false);
              }}
            >
              Confirm and send
            </PillButton>
            <PillButton variant="ghost" arrow={false} onClick={() => setConfirming(false)}>
              Cancel
            </PillButton>
          </div>
        </div>
      )}
      {send.pending && <p className="text-sm text-slate">Sending…</p>}
      <Message state={send.state.error || send.state.ok ? send.state : discount.state.error || discount.state.ok ? discount.state : preview.state} />
    </div>
  );
}

export function RetryEmail({ quoteId }: { quoteId: string }) {
  const retry = useButtonAction(() => retryQuoteEmail(quoteId));
  return (
    <div className="grid gap-2">
      <PillButton variant="outline" onClick={retry.run} disabled={retry.pending}>
        Retry email
      </PillButton>
      <Message state={retry.state} />
    </div>
  );
}

export function NewVersion({ quoteId }: { quoteId: string }) {
  const next = useButtonAction(() => newQuoteVersion(quoteId));
  return (
    <div className="grid gap-2">
      <PillButton variant="outline" onClick={next.run} disabled={next.pending}>
        New version
      </PillButton>
      <Message state={next.state} />
    </div>
  );
}

export function AcceptanceForm({ quoteId, today }: { quoteId: string; today: string }) {
  const [state, action, pending] = useActionState(recordAcceptance.bind(null, quoteId), {});
  return (
    <form action={action} className="grid gap-3">
      <Field label="How did the customer accept?">
        {(id) => (
          <Select id={id} name="method" defaultValue="email">
            {Object.entries(ACCEPTANCE_METHOD_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Date accepted">{(id) => <TextInput id={id} name="accepted_on" type="date" max={today} defaultValue={today} required />}</Field>
      <Field label="Note (optional)">{(id) => <TextArea id={id} name="note" maxLength={1000} />}</Field>
      <PillButton type="submit" variant="primary" disabled={pending}>
        Record acceptance
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function DeclineForm({ quoteId }: { quoteId: string }) {
  const [state, action, pending] = useActionState(recordDeclined.bind(null, quoteId), {});
  return (
    <form action={action} className="grid gap-3">
      <Field label="Reason the customer gave">{(id) => <TextArea id={id} name="reason" maxLength={1000} required />}</Field>
      <PillButton type="submit" variant="outline" disabled={pending}>
        Record declined
      </PillButton>
      <Message state={state} />
    </form>
  );
}
