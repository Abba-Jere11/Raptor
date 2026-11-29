import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Chip, StatusChip } from "@/components/ui/Chip";
import { KeyValueList } from "@/components/ui/Table";
import { StageTracker } from "@/components/ui/StageTracker";
import { CeoShell } from "@/components/portal/CeoShell";
import {
  CancelOrderForm,
  InvoiceActions,
  InvoiceForm,
  MoneyApprovalForm,
  NewInvoiceVersion,
  OrderStatusForm,
  OverrideForm,
  RecordPaymentForm,
  RetryInvoiceEmail,
  RetryReceiptEmail,
} from "@/app/ceo/orders/[id]/OrderForms";
import { requireStaff } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/format";
import { loadInvoiceDocument } from "@/lib/order-document";
import { INVOICE_STATUS_LABEL, ORDER_STATUS_LABEL, ORDER_STEPS, OVERRIDE_STEP_LABEL, PAYMENT_KIND_LABEL, moneyPosition, orderStepIndex, wireReady } from "@/lib/orders";
import { destinationLabel, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Order" };

const money = (cents: number) => `${formatMoney({ cents, currency: "USD" }, { cents: cents % 100 !== 0 })} USD`;

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  const { id } = await params;
  const supabase = await createClient();
  const { data: order } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (!order) notFound();

  const canMoney = staff.role === "ceo" || staff.role === "finance";
  const [{ data: invoices }, { data: customer }, { data: vehicle }, { data: destination }, { data: receipts }, { data: overrides }, { data: reservation }, { data: settings }, { data: payments }, { data: emails }] =
    await Promise.all([
      supabase.from("invoices").select("*").eq("order_id", id).order("created_at", { ascending: false }),
      supabase.from("customers").select("*").eq("id", order.customer_id).maybeSingle(),
      supabase.from("vehicles").select("*").eq("id", order.vehicle_id).maybeSingle(),
      order.destination_id ? supabase.from("destinations").select("*").eq("id", order.destination_id).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from("receipts").select("*").eq("order_id", id).order("issued_at", { ascending: false }),
      supabase.from("order_overrides").select("*").eq("order_id", id).order("recorded_at", { ascending: false }),
      supabase.from("reservations").select("*").eq("order_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("site_settings").select("*").eq("singleton", true).maybeSingle(),
      canMoney ? supabase.from("payments").select("*").eq("order_id", id).order("recorded_at", { ascending: false }) : Promise.resolve({ data: [] as never[] }),
      canMoney ? supabase.from("notification_log").select("*").eq("order_id", id).order("at", { ascending: false }) : Promise.resolve({ data: [] }),
    ]);
  if (!customer || !vehicle) notFound();

  const invoice = (invoices ?? [])[0];
  const invoiceDoc = invoice ? await loadInvoiceDocument(supabase, invoice.id) : null;
  const position = moneyPosition(order.paid_cents, order.total_cents, order.deposit_cents);
  const invoiceSent = invoice?.status === "sent";
  const draft = invoice && (invoice.status === "draft" || invoice.status === "previewed");
  const previewed = invoice?.status === "previewed" && invoice.previewed_revision === invoice.revision;
  const bankReady = settings ? wireReady(settings) : false;
  const sendBlocked = !bankReady ? "Fill the bank details in Website content before this invoice can be sent." : null;
  const lastInvoiceEmail = (emails ?? []).find((e) => e.template_key === "invoice_sent");
  const needsInvoiceRetry = staff.role === "ceo" && invoiceSent && (!invoice?.pdf_path || !lastInvoiceEmail || lastInvoiceEmail.status !== "sent");
  const today = new Date().toISOString().slice(0, 10);
  const unlocked = order.status === "paid_in_full" || ["preparing_documents", "export_in_progress", "shipped", "arrived", "closed"].includes(order.status);

  return (
    <CeoShell
      title={order.reference ?? "Order"}
      active="Orders"
      role={staff.role}
      actions={
        <Link href={routes.ceo.orders} className="text-sm font-semibold underline underline-offset-4">
          All orders
        </Link>
      }
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="grid content-start gap-6">
          <Card className="p-6">
            <p className="flex flex-wrap items-center gap-2">
              <StatusChip status={ORDER_STATUS_LABEL[order.status]} />
              {invoice && <Chip tone="outline">{INVOICE_STATUS_LABEL[invoice.status]}</Chip>}
              {vehicle.status === "reserved" && <StatusChip status="Reserved" />}
              {vehicle.status === "sold" && <StatusChip status="Sold" />}
              <Link href={routes.ceo.quote(order.quote_id)} className="text-sm underline underline-offset-4">
                Open the quotation
              </Link>
            </p>
            <dl className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-sm text-slate">Customer</dt>
                <dd className="font-medium">{customer.name}</dd>
                <dd className="text-sm text-slate break-all">{customer.email}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate">Vehicle</dt>
                <dd className="font-medium">{vehicleTitle(vehicle)}</dd>
                <dd className="font-mono text-xs text-slate">{vehicle.stock_number}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate">Ship to</dt>
                <dd className="font-medium">{destinationLabel(destination)}</dd>
                {order.payment_ref && <dd className="font-mono text-xs text-slate">{order.payment_ref}</dd>}
              </div>
            </dl>
          </Card>

          {invoice && staff.role === "ceo" && draft && (
            <Card className="p-6">
              <h2 className="mb-4 font-display text-base font-semibold">Invoice</h2>
              <p className="mb-4 text-sm text-slate">Lines are copied from the accepted quotation. Saving never sends.</p>
              <InvoiceForm orderId={id} invoice={invoice} />
              <div className="mt-6">
                <InvoiceActions
                  orderId={id}
                  invoiceId={invoice.id}
                  canPreview
                  canSend={Boolean(previewed)}
                  sendTo={customer.email}
                  sendBlocked={sendBlocked}
                />
              </div>
              <p className="mt-4">
                <Link href={`${routes.ceo.order(id)}/invoice/pdf`} className="text-sm font-semibold underline underline-offset-4">
                  Open invoice PDF
                </Link>
              </p>
            </Card>
          )}

          {invoiceSent && invoice && (
            <Card className="p-6">
              <h2 className="mb-3 font-display text-base font-semibold">Invoice {invoice.number}</h2>
              <KeyValueList
                rows={[
                  { label: "Payment reference", value: invoice.payment_ref ?? "—" },
                  { label: "Sent", value: invoice.sent_at ? formatDate(invoice.sent_at) : "—" },
                  { label: "Sent to", value: invoice.sent_to ?? customer.email },
                ]}
              />
              <p className="mt-4 flex flex-wrap gap-4">
                <Link href={`${routes.ceo.order(id)}/invoice/pdf`} className="text-sm font-semibold underline underline-offset-4">
                  Open invoice PDF
                </Link>
              </p>
              {staff.role === "ceo" && needsInvoiceRetry && <div className="mt-4"><RetryInvoiceEmail orderId={id} invoiceId={invoice.id} /></div>}
              {staff.role === "ceo" && <div className="mt-4"><NewInvoiceVersion orderId={id} invoiceId={invoice.id} /></div>}
            </Card>
          )}

          {canMoney && invoiceSent && order.status !== "cancelled" && position.balanceCents > 0 && (
            <Card className="p-6">
              <h2 className="mb-1 font-display text-base font-semibold">Record a payment</h2>
              <p className="mb-4 text-sm text-slate">
                {invoice?.number} · reference {order.payment_ref}
              </p>
              <RecordPaymentForm
                orderId={id}
                balanceCents={position.balanceCents}
                depositOutstanding={position.depositOutstandingCents}
                payInFull={position.payInFull}
                today={today}
              />
            </Card>
          )}

          {(receipts ?? []).length > 0 && (
            <Card className="p-6">
              <h2 className="mb-3 font-display text-base font-semibold">Receipts</h2>
              <ul className="grid gap-3">
                {(receipts ?? []).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-platinum pb-3 last:border-0">
                    <div>
                      <p className="font-mono text-sm font-semibold">{r.number}</p>
                      <p className="text-sm text-slate">
                        {money(r.amount_cents)} · paid to date {money(r.paid_to_date_cents)} · balance {money(r.balance_cents)}
                        {r.paid_in_full ? " · paid in full" : ""}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Link href={`${routes.ceo.order(id)}/receipts/${r.id}/pdf`} className="text-sm font-semibold underline underline-offset-4">
                        Open PDF
                      </Link>
                      {canMoney && !r.pdf_path && <RetryReceiptEmail orderId={id} receiptId={r.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {canMoney && (payments ?? []).length > 0 && (
            <Card className="p-6">
              <h2 className="mb-3 font-display text-base font-semibold">Refund or write-off</h2>
              <p className="mb-4 text-sm text-slate">The original payment is never edited. A correction is a new linked entry after CEO approval.</p>
              <MoneyApprovalForm orderId={id} payments={payments ?? []} />
            </Card>
          )}
        </div>

        <div className="grid content-start gap-6">
          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">{vehicleTitle(vehicle)}</h2>
            <KeyValueList
              className="mt-4"
              rows={[
                { label: "Order total", value: money(order.total_cents) },
                {
                  label: position.payInFull ? "Pay in full" : `Deposit${invoice?.deposit_due ? ` due ${formatDate(invoice.deposit_due)}` : ""}`,
                  value: money(position.payInFull ? order.total_cents : order.deposit_cents),
                },
                { label: "Received to date", value: money(order.paid_cents) },
                { label: "Balance outstanding", value: money(position.shortfallCents), strong: true },
              ]}
            />
          </Card>
          <Card className="p-6">
            <h2 className="font-display text-lg font-semibold">Gated steps</h2>
            <p className="text-sm text-slate">
              Purchase and shipping wait until paid in full, unless the CEO records an override.
            </p>
            <div className="mt-4">
              <StageTracker
                label="Order steps"
                stages={ORDER_STEPS.map((label) => ({ label }))}
                current={orderStepIndex(order.status, invoiceSent, order.paid_cents, order.deposit_cents)}
              />
            </div>
            {reservation && (
              <p className="mt-4 text-sm text-slate">
                Reservation {reservation.status}
                {reservation.released_reason ? ` · ${reservation.released_reason}` : ""}
              </p>
            )}
            {(overrides ?? []).map((o) => (
              <p key={o.id} className="mt-2 text-sm text-slate">
                Override: {OVERRIDE_STEP_LABEL[o.step]} · {o.reason}
              </p>
            ))}
            {!unlocked && staff.role === "ceo" && order.status !== "cancelled" && (
              <div className="mt-4">
                <OverrideForm orderId={id} />
              </div>
            )}
            {staff.role === "ceo" && order.status !== "cancelled" && (
              <div className="mt-6">
                <OrderStatusForm orderId={id} current={order.status} />
              </div>
            )}
          </Card>
          {invoiceDoc && (
            <Card className="p-6">
              <h2 className="mb-3 font-display text-base font-semibold">Payable lines</h2>
              <ul className="text-sm">
                {invoiceDoc.lines.map((line) => (
                  <li key={line.id} className="flex justify-between gap-3 py-1">
                    <span>{line.label}</span>
                    <span className="tabular">{line.kind === "discount" ? `−${money(line.amount_cents)}` : money(line.amount_cents)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {staff.role === "ceo" && order.status !== "cancelled" && (
            <Card className="p-6">
              <h2 className="mb-3 font-display text-base font-semibold">Cancel</h2>
              <CancelOrderForm orderId={id} />
            </Card>
          )}
        </div>
      </div>
    </CeoShell>
  );
}
