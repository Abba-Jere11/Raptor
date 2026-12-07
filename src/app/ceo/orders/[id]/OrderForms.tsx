"use client";

import { useActionState, useState, useTransition } from "react";
import type { ActionState } from "@/app/ceo/actions";
import {
  cancelOrder,
  newInvoiceVersion,
  previewInvoice,
  recordOverride,
  recordPayment,
  requestMoneyApproval,
  retryInvoiceEmail,
  retryReceiptEmail,
  saveInvoice,
  sendInvoice,
  sendOrderConfirmation,
  sendOrderUpdate,
  setOrderStatus,
} from "@/app/ceo/orders/actions";
import { PillButton } from "@/components/ui/Button";
import { Checkbox, Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import type { EmailTemplate, Invoice, OrderOverrideStep, Payment, PaymentKind } from "@/lib/db/types";
import { renderEmail, type MergeValues, type VehicleEmailImage } from "@/lib/email/render";
import { LATER_ORDER_STATUSES, ORDER_STATUS_LABEL, OVERRIDE_STEP_LABEL, PAYMENT_KIND_LABEL } from "@/lib/orders";

function Message({ state }: { state: ActionState }) {
  if (state.error) return <p className="text-sm text-crimson" role="alert">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-success" role="status">{state.ok}</p>;
  return null;
}

function dollars(cents: number | null) {
  return cents === null ? "" : (cents / 100).toFixed(2).replace(/\.00$/, "");
}

function useButtonAction(fn: () => Promise<ActionState>) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionState>({});
  return { pending, state, run: () => start(async () => setState(await fn())) };
}

export function InvoiceForm({ orderId, invoice }: { orderId: string; invoice: Invoice }) {
  const [state, action, pending] = useActionState(saveInvoice.bind(null, orderId, invoice.id), {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Deposit (USD)" hint="Enter 0 to require payment in full.">
        {(id) => <TextInput id={id} name="deposit" inputMode="decimal" defaultValue={dollars(invoice.deposit_cents)} className="tabular" required />}
      </Field>
      <Field label="Deposit due">
        {(id) => <TextInput id={id} name="deposit_due" type="date" defaultValue={invoice.deposit_due ?? ""} />}
      </Field>
      <Field label="Note on the invoice (optional)" className="sm:col-span-2">
        {(id) => <TextArea id={id} name="notes" defaultValue={invoice.notes ?? ""} maxLength={1000} />}
      </Field>
      <div className="sm:col-span-2 flex items-center gap-3">
        <PillButton type="submit" variant="dark" disabled={pending}>
          {pending ? "Saving…" : "Save invoice"}
        </PillButton>
        <Message state={state} />
      </div>
    </form>
  );
}

export function InvoiceActions({
  orderId,
  invoiceId,
  canPreview,
  canSend,
  sendTo,
  sendBlocked,
}: {
  orderId: string;
  invoiceId: string;
  canPreview: boolean;
  canSend: boolean;
  sendTo: string;
  sendBlocked: string | null;
}) {
  const preview = useButtonAction(() => previewInvoice(orderId, invoiceId));
  const send = useButtonAction(() => sendInvoice(orderId, invoiceId));
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <PillButton variant="dark" onClick={preview.run} disabled={!canPreview || preview.pending}>
          {preview.pending ? "Preparing preview…" : "Preview"}
        </PillButton>
        {!confirming ? (
          <PillButton variant="primary" onClick={() => setConfirming(true)} disabled={!canSend || Boolean(sendBlocked)}>
            Send invoice
          </PillButton>
        ) : null}
      </div>
      {sendBlocked && <p className="text-sm text-slate">{sendBlocked}</p>}
      {!canSend && !sendBlocked && <p className="text-sm text-slate">Preview the current version to enable Send.</p>}
      {confirming && (
        <div role="alertdialog" aria-label="Confirm sending invoice" className="rounded-panel border border-charcoal p-4">
          <p className="font-semibold">Send this invoice to {sendTo}?</p>
          <p className="mt-1 text-sm text-slate">It gets its number and payment reference. After send it cannot be edited.</p>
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
      <Message state={send.state.error || send.state.ok ? send.state : preview.state} />
    </div>
  );
}

export function RetryInvoiceEmail({ orderId, invoiceId }: { orderId: string; invoiceId: string }) {
  const retry = useButtonAction(() => retryInvoiceEmail(orderId, invoiceId));
  return (
    <div className="grid gap-2">
      <PillButton variant="outline" onClick={retry.run} disabled={retry.pending}>
        Retry invoice email
      </PillButton>
      <Message state={retry.state} />
    </div>
  );
}

export function NewInvoiceVersion({ orderId, invoiceId }: { orderId: string; invoiceId: string }) {
  const next = useButtonAction(() => newInvoiceVersion(orderId, invoiceId));
  return (
    <div className="grid gap-2">
      <PillButton variant="outline" onClick={next.run} disabled={next.pending}>
        New invoice version
      </PillButton>
      <Message state={next.state} />
    </div>
  );
}

export function RecordPaymentForm({
  orderId,
  balanceCents,
  depositOutstanding,
  payInFull,
  today,
}: {
  orderId: string;
  balanceCents: number;
  depositOutstanding: number;
  payInFull: boolean;
  today: string;
}) {
  const [state, action, pending] = useActionState(recordPayment.bind(null, orderId), {});
  const [confirmed, setConfirmed] = useState(false);
  const defaultKind: PaymentKind = payInFull || depositOutstanding === 0 ? "balance" : "deposit";
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount received (USD)">
          {(id) => (
            <TextInput
              id={id}
              name="amount"
              inputMode="decimal"
              required
              className="tabular"
              defaultValue={dollars(depositOutstanding > 0 ? depositOutstanding : balanceCents)}
            />
          )}
        </Field>
        <Field label="Date received">{(id) => <TextInput id={id} name="received_on" type="date" max={today} defaultValue={today} required />}</Field>
        <Field label="Applies to">
          {(id) => (
            <Select id={id} name="kind" defaultValue={defaultKind}>
              {!payInFull && depositOutstanding > 0 && <option value="deposit">{PAYMENT_KIND_LABEL.deposit}</option>}
              <option value="part_payment">{PAYMENT_KIND_LABEL.part_payment}</option>
              <option value="balance">{PAYMENT_KIND_LABEL.balance}</option>
            </Select>
          )}
        </Field>
        <Field label="Bank reference">{(id) => <TextInput id={id} name="bank_reference" required className="font-mono" maxLength={80} />}</Field>
      </div>
      <div className="rounded-panel border-2 border-charcoal p-4">
        <Checkbox
          label="I have seen this money arrive in the Raptors bank account."
          description="Not a screenshot, not a customer's message: the bank statement or banking app."
          checked={confirmed}
          onChange={setConfirmed}
        />
        <input type="hidden" name="funds_cleared" value={confirmed ? "on" : ""} />
      </div>
      <PillButton type="submit" variant="primary" disabled={!confirmed || pending}>
        {pending ? "Recording…" : "Confirm and record payment"}
      </PillButton>
      {!confirmed && <p className="text-sm text-slate">Tick the bank confirmation to enable this button.</p>}
      <Message state={state} />
    </form>
  );
}

export function ReceiptEmailActions({
  orderId,
  receiptId,
  sent,
  templateAvailable,
}: {
  orderId: string;
  receiptId: string;
  sent: boolean;
  templateAvailable: boolean;
}) {
  const retry = useButtonAction(() => retryReceiptEmail(orderId, receiptId));
  return (
    <div className="grid gap-2">
      {sent ? (
        <p className="text-sm text-success">Receipt email sent.</p>
      ) : (
        <PillButton variant="outline" onClick={retry.run} disabled={retry.pending || !templateAvailable}>
          {retry.pending ? "Sending receipt email…" : "Send receipt email"}
        </PillButton>
      )}
      {!sent && !templateAvailable && <p className="text-sm text-slate">The receipt email wording must be approved before sending.</p>}
      <Message state={retry.state} />
    </div>
  );
}

export function OrderConfirmationActions({
  orderId,
  sent,
  templateAvailable,
}: {
  orderId: string;
  sent: boolean;
  templateAvailable: boolean;
}) {
  const action = useButtonAction(() => sendOrderConfirmation(orderId));
  return (
    <div className="grid gap-2">
      {sent ? (
        <p className="text-sm text-success">Order confirmation email sent.</p>
      ) : (
        <PillButton variant="primary" onClick={action.run} disabled={action.pending || !templateAvailable}>
          {action.pending ? "Sending confirmation…" : "Send order confirmation"}
        </PillButton>
      )}
      {!sent && !templateAvailable && <p className="text-sm text-slate">The order confirmation wording must be approved before sending.</p>}
      <Message state={action.state} />
    </div>
  );
}

export function OverrideForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(recordOverride.bind(null, orderId), {});
  return (
    <form action={action} className="grid gap-3">
      <Field label="Gated step">
        {(id) => (
          <Select id={id} name="step" defaultValue="book_shipping">
            {(Object.keys(OVERRIDE_STEP_LABEL) as OrderOverrideStep[]).map((step) => (
              <option key={step} value={step}>
                {OVERRIDE_STEP_LABEL[step]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Reason (logged)">
        {(id) => <TextArea id={id} name="reason" required minLength={8} maxLength={500} />}
      </Field>
      <PillButton type="submit" variant="dark" disabled={pending}>
        Record override
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function MoneyApprovalForm({ orderId, payments }: { orderId: string; payments: Payment[] }) {
  const [state, action, pending] = useActionState(requestMoneyApproval.bind(null, orderId), {});
  const [type, setType] = useState("refund");
  return (
    <form action={action} className="grid gap-3">
      <Field label="Request">
        {(id) => (
          <Select id={id} name="type" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="refund">Refund</option>
            <option value="write_off">Write-off</option>
            <option value="status_override">Unlock a gated step</option>
          </Select>
        )}
      </Field>
      {(type === "refund" || type === "write_off") && (
        <>
          <Field label="Amount (USD)">{(id) => <TextInput id={id} name="amount" inputMode="decimal" required className="tabular" />}</Field>
          {payments.length > 0 && (
            <Field label="Original payment (optional)">
              {(id) => (
                <Select id={id} name="payment_id" defaultValue="">
                  <option value="">Not linked</option>
                  {payments.map((p) => (
                    <option key={p.id} value={p.id}>
                      {PAYMENT_KIND_LABEL[p.kind]} · {dollars(p.amount_cents)} · {p.bank_reference}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </>
      )}
      {type === "status_override" && (
        <Field label="Gated step">
          {(id) => (
            <Select id={id} name="step" defaultValue="book_shipping">
              {(Object.keys(OVERRIDE_STEP_LABEL) as OrderOverrideStep[]).map((step) => (
                <option key={step} value={step}>
                  {OVERRIDE_STEP_LABEL[step]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field label="Summary">
        {(id) => <TextArea id={id} name="summary" required maxLength={400} />}
      </Field>
      <PillButton type="submit" variant="outline" disabled={pending}>
        Send to the CEO
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function CancelOrderForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(cancelOrder.bind(null, orderId), {});
  return (
    <form action={action} className="grid gap-3">
      <Field label="Reason">{(id) => <TextArea id={id} name="reason" required minLength={8} maxLength={500} />}</Field>
      <PillButton type="submit" variant="outline" disabled={pending}>
        Cancel order
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function OrderStatusForm({ orderId, current }: { orderId: string; current: string }) {
  const [state, action, pending] = useActionState(setOrderStatus.bind(null, orderId), {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <Field label="Move order on">
        {(id) => (
          <Select id={id} name="status" defaultValue={LATER_ORDER_STATUSES.includes(current as never) ? current : "preparing_documents"}>
            {LATER_ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ORDER_STATUS_LABEL[status]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <PillButton type="submit" variant="dark" disabled={pending}>
        Update
      </PillButton>
      <div className="sm:col-span-2">
        <Message state={state} />
      </div>
    </form>
  );
}

export function OrderUpdateForm({
  orderId,
  template,
  values,
  siteUrl,
  footer,
  vehicleGalleryImages,
}: {
  orderId: string;
  template: EmailTemplate | null;
  values: MergeValues;
  siteUrl: string;
  footer: string;
  vehicleGalleryImages: VehicleEmailImage[];
}) {
  const [state, action, pending] = useActionState(sendOrderUpdate.bind(null, orderId), {});
  const [message, setMessage] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const preview = template
    ? renderEmail(template, { ...values, update_message: message }, { siteUrl, footer, vehicleGalleryImages })
    : null;
  return (
    <form action={action} className="grid gap-3">
      <Field label="Customer update">
        {(id) => (
          <TextArea
            id={id}
            name="message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            required
            minLength={8}
            maxLength={2000}
            placeholder="Share the relevant progress or next step."
          />
        )}
      </Field>
      <PillButton
        type="button"
        variant="outline"
        disabled={!preview || message.trim().length < 8}
        onClick={() => setShowPreview(true)}
      >
        Preview email
      </PillButton>
      <PillButton type="submit" variant="outline" disabled={pending || !template}>
        Send branded update
      </PillButton>
      {!template && <p className="text-sm text-slate">The CEO must approve the order update template before it can be sent.</p>}
      <Message state={state} />
      {showPreview && preview && (
        <div className="overflow-hidden rounded-panel border border-platinum bg-platinum/40">
          <div className="border-b border-platinum px-4 py-3">
            <p className="text-sm font-semibold">Email preview</p>
            <p className="text-xs text-slate">Subject: {preview.subject}</p>
          </div>
          <iframe title="Order update email preview" srcDoc={preview.html} sandbox="" className="h-[560px] w-full border-0 bg-white" />
        </div>
      )}
    </form>
  );
}
