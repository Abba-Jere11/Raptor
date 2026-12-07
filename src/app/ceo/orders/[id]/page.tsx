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
  OrderConfirmationActions,
  OrderStatusForm,
  OverrideForm,
  OrderUpdateForm,
  RecordPaymentForm,
  ReceiptEmailActions,
  RetryInvoiceEmail,
} from "@/app/ceo/orders/[id]/OrderForms";
import { requireStaff } from "@/lib/auth";
import { currentTemplate, customerEmailFooter, customerPaymentDetails } from "@/lib/email/send";
import { renderEmail } from "@/lib/email/render";
import { env } from "@/lib/env";
import { formatDate, formatMoney } from "@/lib/format";
import { loadInvoiceDocument } from "@/lib/order-document";
import { loadVehicleEmailImages } from "@/lib/media/cover";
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
  const [{ data: invoices }, { data: customer }, { data: vehicle }, { data: destination }, { data: receipts }, { data: overrides }, { data: reservation }, { data: settings }, { data: payments }, { data: emails }, { data: communications }, { data: quote }] =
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
      canMoney ? supabase.from("customer_communications").select("*").eq("order_id", id).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
      supabase.from("quotes").select("number").eq("id", order.quote_id).maybeSingle(),
    ]);
  if (!customer || !vehicle) notFound();

  const invoice = (invoices ?? [])[0];
  const invoiceDoc = invoice ? await loadInvoiceDocument(supabase, invoice.id) : null;
  const [vehicleImages, emailFooter, orderUpdateTemplate, invoiceTemplate, orderConfirmationTemplate, paymentReceivedTemplate, paidInFullTemplate] = await Promise.all([
    loadVehicleEmailImages(vehicle.id, env.siteUrl),
    customerEmailFooter(),
    staff.role === "ceo" || staff.role === "sales" ? currentTemplate("order_status_update", "customer") : Promise.resolve(null),
    staff.role === "ceo" ? currentTemplate("invoice_sent", "customer") : Promise.resolve(null),
    staff.role === "ceo" ? currentTemplate("order_confirmation", "customer") : Promise.resolve(null),
    canMoney ? currentTemplate("payment_received", "customer") : Promise.resolve(null),
    canMoney ? currentTemplate("paid_in_full", "customer") : Promise.resolve(null),
  ]);
  const position = moneyPosition(order.paid_cents, order.total_cents, order.deposit_cents);
  const invoiceSent = invoice?.status === "sent";
  const draft = invoice && (invoice.status === "draft" || invoice.status === "previewed");
  const previewed = invoice?.status === "previewed" && invoice.previewed_revision === invoice.revision;
  const bankReady = settings ? wireReady(settings) : false;
  const sendBlocked = !bankReady
    ? "Fill the bank details in Website content before this invoice can be sent."
    : !invoiceTemplate
      ? "The invoice email wording is not approved yet. Approve it in Email templates before sending."
      : null;
  const lastInvoiceEmail = (emails ?? []).find((e) => e.template_key === "invoice_sent");
  const needsInvoiceRetry = staff.role === "ceo" && invoiceSent && (!invoice?.pdf_path || !lastInvoiceEmail || lastInvoiceEmail.status !== "sent");
  const today = new Date().toISOString().slice(0, 10);
  const unlocked = order.status === "paid_in_full" || ["preparing_documents", "export_in_progress", "shipped", "arrived", "closed"].includes(order.status);
  const invoiceEmail =
    invoiceTemplate && invoiceDoc && previewed
      ? renderEmail(
          invoiceTemplate,
          {
            customer_name: customer.name,
            invoice_number: invoiceDoc.invoice.number ?? "Invoice number assigned on send",
            vehicle_title: vehicleTitle(vehicle),
            vehicle_reference: vehicle.stock_number,
            vehicle_price: formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency }),
            vehicle_status: vehicle.status,
            vehicle_url: `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}`,
            vehicle_image_url: vehicleImages.primary?.url ?? null,
            destination: destinationLabel(destination),
            invoice_total: money(invoiceDoc.invoice.total_cents),
            payment_ref: invoiceDoc.invoice.payment_ref ?? "",
            deposit_line: invoiceDoc.invoice.deposit_cents === 0
              ? `Pay in full: ${money(invoiceDoc.invoice.total_cents)}.`
              : `Deposit due${invoiceDoc.invoice.deposit_due ? ` ${formatDate(invoiceDoc.invoice.deposit_due)}` : ""}: ${money(invoiceDoc.invoice.deposit_cents)}. Balance after deposit: ${money(invoiceDoc.invoice.total_cents - invoiceDoc.invoice.deposit_cents)}.`,
          },
          {
            siteUrl: env.siteUrl,
            footer: emailFooter,
            paymentDetails: customerPaymentDetails(),
            vehicleGalleryImages: vehicleImages.additional,
          },
        )
      : null;
  const orderConfirmationEmail = orderConfirmationTemplate
    ? renderEmail(
        orderConfirmationTemplate,
        {
          customer_name: customer.name,
          order_reference: order.reference ?? "Raptors order",
          quote_number: quote?.number ?? "Quotation",
          vehicle_title: vehicleTitle(vehicle),
          vehicle_reference: vehicle.stock_number,
          vehicle_price: formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency }),
          vehicle_status: vehicle.status,
          vehicle_url: `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}`,
          vehicle_image_url: vehicleImages.primary?.url ?? null,
        },
        { siteUrl: env.siteUrl, footer: emailFooter, vehicleGalleryImages: vehicleImages.additional },
      )
    : null;
  const orderConfirmationSent = (communications ?? []).some(
    (communication) => communication.idempotency_key === `template:order_confirmation:${order.id}` && communication.status === "sent",
  );
  const receiptPreviews = (receipts ?? []).map((receipt) => {
    const key = receipt.paid_in_full ? "paid_in_full" : "payment_received";
    const template = receipt.paid_in_full ? paidInFullTemplate : paymentReceivedTemplate;
    const communicationKey = `template:${key}:${receipt.id}`;
    const sent = (communications ?? []).some(
      (communication) => communication.idempotency_key === communicationKey && communication.status === "sent",
    );
    const email = template
      ? renderEmail(
          template,
          {
            customer_name: customer.name,
            receipt_number: receipt.number,
            order_reference: order.reference ?? "",
            payment_ref: order.payment_ref ?? "",
            amount: money(receipt.amount_cents),
            paid_to_date: money(receipt.paid_to_date_cents),
            balance: money(receipt.balance_cents),
            vehicle_title: vehicleTitle(vehicle),
            vehicle_reference: vehicle.stock_number,
            vehicle_price: formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency }),
            vehicle_status: vehicle.status,
            vehicle_url: `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}`,
            vehicle_image_url: vehicleImages.primary?.url ?? null,
          },
          {
            siteUrl: env.siteUrl,
            footer: emailFooter,
            paymentDetails: customerPaymentDetails(),
            vehicleGalleryImages: vehicleImages.additional,
          },
        )
      : null;
    return { receipt, key, email, sent, templateAvailable: Boolean(template) };
  });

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
              {invoiceEmail && (
                <div className="mt-6 overflow-hidden rounded-panel border border-platinum">
                  <div className="border-b border-platinum px-4 py-3">
                    <h3 className="text-sm font-semibold">Invoice email preview</h3>
                    <p className="text-xs text-slate">To {customer.email} · Subject: {invoiceEmail.subject}</p>
                  </div>
                  <iframe title="Invoice email preview" srcDoc={invoiceEmail.html} sandbox="" className="h-[620px] w-full bg-white" />
                </div>
              )}
              <p className="mt-4">
                <Link href={`${routes.ceo.order(id)}/invoice/pdf`} className="text-sm font-semibold underline underline-offset-4">
                  Open invoice PDF
                </Link>
              </p>
            </Card>
          )}

          {staff.role === "ceo" && order.status !== "cancelled" && !orderConfirmationSent && (
            <Card className="p-6">
              <h2 className="mb-1 font-display text-base font-semibold">Order confirmation email</h2>
              <p className="mb-4 text-sm text-slate">Review the message and vehicle photo before sending it to {customer.email}.</p>
              {orderConfirmationEmail ? (
                <div className="mb-4 overflow-hidden rounded-panel border border-platinum">
                  <div className="border-b border-platinum px-4 py-3">
                    <h3 className="text-sm font-semibold">Email preview</h3>
                    <p className="text-xs text-slate">To {customer.email} · Subject: {orderConfirmationEmail.subject}</p>
                  </div>
                  <iframe title="Order confirmation email preview" srcDoc={orderConfirmationEmail.html} sandbox="" className="h-[560px] w-full bg-white" />
                </div>
              ) : (
                <p className="mb-4 text-sm text-slate">The CEO must approve the order confirmation template before it can be sent.</p>
              )}
              <OrderConfirmationActions orderId={id} sent={false} templateAvailable={Boolean(orderConfirmationTemplate)} />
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
                {receiptPreviews.map(({ receipt, email, sent, templateAvailable }) => (
                  <li key={receipt.id} className="grid gap-3 border-b border-platinum pb-4 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-semibold">{receipt.number}</p>
                        <p className="text-sm text-slate">
                          {money(receipt.amount_cents)} · paid to date {money(receipt.paid_to_date_cents)} · balance {money(receipt.balance_cents)}
                          {receipt.paid_in_full ? " · paid in full" : ""}
                        </p>
                      </div>
                      <Link href={`${routes.ceo.order(id)}/receipts/${receipt.id}/pdf`} className="text-sm font-semibold underline underline-offset-4">
                        Open PDF
                      </Link>
                    </div>
                    {canMoney && email && (
                      <div className="overflow-hidden rounded-panel border border-platinum">
                        <div className="border-b border-platinum px-4 py-3">
                          <h3 className="text-sm font-semibold">Receipt email preview</h3>
                          <p className="text-xs text-slate">To {customer.email} · Subject: {email.subject}</p>
                        </div>
                        <iframe title={`Receipt email preview ${receipt.number}`} srcDoc={email.html} sandbox="" className="h-[560px] w-full bg-white" />
                      </div>
                    )}
                    {canMoney && <ReceiptEmailActions orderId={id} receiptId={receipt.id} sent={sent} templateAvailable={templateAvailable} />}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {canMoney && (
            <Card className="p-6">
              <h2 className="mb-3 font-display text-base font-semibold">Customer communication</h2>
              {(communications ?? []).length === 0 ? (
                <p className="text-sm text-slate">No order or payment emails have been recorded.</p>
              ) : (
                <ul className="divide-y divide-platinum">
                  {(communications ?? []).map((communication) => (
                    <li key={communication.id} className="py-3">
                      <details>
                        <summary className="cursor-pointer list-none">
                          <p className="flex flex-wrap items-center gap-2">
                            <Chip tone={communication.status === "sent" ? "success" : communication.status === "failed" ? "brand" : "warning"}>
                              {communication.status === "sent" ? "Sent" : communication.status === "failed" ? "Failed" : "Pending"}
                            </Chip>
                            <Chip tone="outline">{communication.kind.replaceAll("_", " ")}</Chip>
                            <span className="text-sm font-medium">{communication.subject}</span>
                          </p>
                          <p className="mt-1 text-xs text-slate">
                            To {communication.to_email} · {communication.sent_at ? formatDate(communication.sent_at) : formatDate(communication.created_at)}
                          </p>
                        </summary>
                        <p className="mt-3 whitespace-pre-wrap text-sm">{communication.text_body}</p>
                        {communication.error && <p className="mt-2 text-xs text-crimson">{communication.error}</p>}
                      </details>
                    </li>
                  ))}
                </ul>
              )}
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
          {order.status !== "cancelled" && (staff.role === "ceo" || staff.role === "sales") && (
            <Card className="p-6">
              <h2 className="mb-3 font-display text-base font-semibold">Send order update</h2>
              <p className="mb-4 text-sm text-slate">Send a relevant progress update using the approved Raptors email template.</p>
              <OrderUpdateForm
                orderId={id}
                template={orderUpdateTemplate}
                siteUrl={env.siteUrl}
                footer={emailFooter}
                vehicleGalleryImages={vehicleImages.additional}
                values={{
                  customer_name: customer.name,
                  order_reference: order.reference ?? "Raptors order",
                  order_status: ORDER_STATUS_LABEL[order.status],
                  vehicle_title: vehicleTitle(vehicle),
                  vehicle_reference: vehicle.stock_number,
                  vehicle_price: formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency }),
                  vehicle_status: vehicle.status,
                  vehicle_url: `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}`,
                  vehicle_image_url: vehicleImages.primary?.url ?? null,
                }}
              />
            </Card>
          )}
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
