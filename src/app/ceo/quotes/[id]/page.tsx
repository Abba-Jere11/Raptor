import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Chip, StatusChip } from "@/components/ui/Chip";
import { CeoShell } from "@/components/portal/CeoShell";
import { MailVehiclePhoto } from "@/components/portal/MailVehiclePhoto";
import {
  AcceptanceForm,
  AddLineForm,
  AddLocalForm,
  DiscountApprovalAction,
  DeclineForm,
  DraftActions,
  HeaderForm,
  LineRow,
  LocalRow,
  NewVersion,
  PreviewQuoteAction,
  RetryEmail,
} from "@/app/ceo/quotes/[id]/QuoteEditor";
import { requireStaff } from "@/lib/auth";
import { renderEmail } from "@/lib/email/render";
import { currentTemplate, customerEmailFooter } from "@/lib/email/send";
import { env } from "@/lib/env";
import { formatDate, formatMoney } from "@/lib/format";
import { loadQuoteDocument } from "@/lib/quote-document";
import { ACCEPTANCE_METHOD_LABEL, quoteLineAmounts, QUOTE_STATUS_LABEL, destinationLabel, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { loadVehicleEmailImages } from "@/lib/media/cover";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Quotation" };

const money = (cents: number) => `${formatMoney({ cents, currency: "USD" })} USD`;
const tableMoney = (cents: number) => formatMoney({ cents, currency: "USD" }, { cents: true });
const quoteCardStyle = { borderRadius: "6px", boxShadow: "none" };

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  const { id } = await params;
  const supabase = await createClient();
  await supabase.rpc("expire_quotes");
  const doc = await loadQuoteDocument(supabase, id);
  if (!doc) notFound();
  const { quote, lines, local, customer, vehicle, destination, totals } = doc;

  const canWork = staff.role === "ceo" || staff.role === "sales";
  const draft = quote.status === "draft" || quote.status === "previewed";
  const editable = canWork && draft;
  const [{ data: problemRows }, { data: destinations }, { data: emails }, template, { data: order }, emailFooter] = await Promise.all([
    draft ? supabase.rpc("quote_problems", { p_id: id }) : Promise.resolve({ data: [] as { reason: string }[] }),
    supabase.from("destinations").select("*").order("country").order("port"),
    canWork ? supabase.from("notification_log").select("*").eq("quote_id", id).order("at", { ascending: false }) : Promise.resolve({ data: [] }),
    canWork ? currentTemplate("quotation_sent", "customer") : Promise.resolve(null),
    supabase.from("orders").select("id, reference, status").eq("quote_id", id).maybeSingle(),
    customerEmailFooter(),
  ]);
  const issues = (problemRows ?? []).map((row) => row.reason);
  const previewed = quote.status === "previewed" && quote.previewed_revision === quote.revision;
  const lastEmail = (emails ?? [])[0];
  const needsRetry = canWork && !draft && quote.status !== "superseded" && (!quote.pdf_path || !lastEmail || lastEmail.status !== "sent");

  const vehicleImages = await loadVehicleEmailImages(vehicle.id, env.siteUrl);
  const orderedLines = [...lines].sort((a, b) => (a.kind === "vehicle" ? -1 : b.kind === "vehicle" ? 1 : a.position - b.position));
  const amounts = quoteLineAmounts(orderedLines);
  const amountByLineId = new Map(orderedLines.map((line, index) => [line.id, amounts[index]]));
  const regularLines = orderedLines.filter((line) => line.kind !== "discount");
  const discountLines = orderedLines.filter((line) => line.kind === "discount");
  const pdfHref = `${routes.ceo.quote(quote.id)}/pdf`;
  const shippingMethod = quote.shipping_method === "roro" ? "Roll-On/Roll-Off" : quote.shipping_method === "container" ? "Container" : "To confirm";
  const email =
    template && previewed
      ? renderEmail(
          template,
          {
            customer_name: customer.name,
            quote_number: quote.number ?? "Q-number assigned on send",
            vehicle_title: vehicleTitle(vehicle),
            vehicle_reference: vehicle.stock_number,
            vehicle_price: money(vehicle.price_cents),
            vehicle_status: vehicle.status,
            vehicle_url: `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}`,
            vehicle_image_url: vehicleImages.primary?.url ?? null,
            destination: destinationLabel(destination),
            quote_total: money(totals.totalCents),
            valid_until: formatDate(quote.valid_until),
          },
          {
            siteUrl: env.siteUrl,
            footer: emailFooter,
            vehicleGalleryImages: vehicleImages.additional,
          },
        )
      : null;

  const today = new Date().toISOString().slice(0, 10);
  const validityDays = Math.ceil((Date.parse(`${quote.valid_until}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const validityPeriodDays = Math.max(0, Math.ceil((Date.parse(`${quote.valid_until}T00:00:00Z`) - Date.parse(`${(quote.sent_at ?? quote.created_at).slice(0, 10)}T00:00:00Z`)) / 86_400_000));
  const validityLabel = validityDays > 0
    ? `(${validityDays} days)`
    : validityDays === 0 ? "(expires today)" : `(expired ${Math.abs(validityDays)} days ago)`;

  return (
    <CeoShell
      title={staff.role === "ceo" ? quote.number ?? `Draft quotation, version ${quote.revision}` : "Quotation"}
      active="Quotes"
      role={staff.role}
      quotationDashboard={staff.role === "ceo"}
      actions={
        <Link href={routes.ceo.quotes} className="text-sm font-semibold underline underline-offset-4">
          All quotations
        </Link>
      }
    >
      <div className="mx-auto max-w-[1740px]">
        <div className="mb-2">
          <Link href={routes.ceo.quotes} className="inline-flex items-center gap-2 text-sm font-medium text-charcoal hover:text-crimson">
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 4-6 6 6 6M6 10h11" />
            </svg>
            Back to Quotations
          </Link>
          <div className="mt-1 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-lg font-bold tracking-tight sm:text-xl">
                  Quotation #{quote.number ?? `Draft ${quote.revision}`}
                </h1>
                {quote.status === "sent" ? <Chip tone="success">Active</Chip> : <StatusChip status={QUOTE_STATUS_LABEL[quote.status]} />}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-charcoal sm:text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="10" cy="6" r="3" /><path d="M4 17a6 6 0 0 1 12 0" />
                  </svg>
                  {customer.name}
                </span>
                <span aria-hidden className="text-[#c7cbd0]">|</span>
                <a href={`mailto:${customer.email}`} className="inline-flex items-center gap-1.5 break-all hover:text-crimson">
                  <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2.5" y="4" width="15" height="12" rx="1.5" /><path d="m3 5 7 6 7-6" />
                  </svg>
                  {customer.email}
                </a>
                <span aria-hidden className="text-[#c7cbd0]">|</span>
                <span className="inline-flex items-center gap-1.5">
                  <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="14" height="13" rx="1.5" /><path d="M6 2v4m8-4v4M3 8h14" />
                  </svg>
                  {formatDate(quote.sent_at ?? quote.created_at)}
                </span>
                <span aria-hidden className="text-[#c7cbd0]">|</span>
                <span className="inline-flex items-center gap-1.5">
                  <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                    <circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 2" />
                  </svg>
                  Valid Until: {formatDate(quote.valid_until)} {validityLabel}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="submit"
                form="quote-header-form"
                disabled={!editable}
                title={editable ? "Save draft details" : "Only draft quotations can be saved"}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-crimson bg-white px-2.5 text-xs font-semibold text-crimson hover:bg-crimson/5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 3h10l3 3v11H3V3zM6 3v5h8V3M6 17v-6h8v6" />
                </svg>
                Save Draft
              </button>
              {draft && canWork ? (
                <DraftActions
                  quoteId={quote.id}
                  canPreview={issues.length === 0}
                  canSend={previewed && issues.length === 0}
                  sendTo={customer.email}
                  needsDiscountApproval={issues.includes("This discount needs CEO approval.")}
                  sendBlocked={template ? null : "The quotation email wording is not approved yet. The CEO approves it in Email templates."}
                  compact
                  showMore={false}
                />
              ) : (
                <button type="button" disabled title="Only draft quotations can be sent" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-crimson px-2.5 text-xs font-semibold text-white opacity-60">
                  <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m2 3 16 7-16 7 3-7zM5 10h13" />
                  </svg>
                  Send Quotation
                </button>
              )}
              <a href={pdfHref} download={`${quote.number ?? `Q-${quote.id}`}.pdf`} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#cfd3d8] bg-white px-2.5 text-xs font-semibold hover:border-charcoal">
                <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 3v9m0 0 3-3m-3 3-3-3M4 13v4h12v-4" />
                </svg>
                Download
              </a>
              <a href={pdfHref} target="_blank" rel="noreferrer" title="Open the quotation PDF to print it" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#cfd3d8] bg-white px-2.5 text-xs font-semibold hover:border-charcoal">
                <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 7V3h10v4M5 15H3V8h14v7h-2M5 12h10v5H5z" />
                </svg>
                Print
              </a>
              {!draft && (
                <details className="relative">
                  <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-[#cfd3d8] bg-white px-2.5 text-xs font-semibold [&::-webkit-details-marker]:hidden">
                    More <span aria-hidden className="text-xs">⌄</span>
                  </summary>
                  <div className="absolute right-0 top-full z-30 mt-1 grid min-w-56 gap-2 rounded-md border border-platinum bg-white p-3 text-charcoal shadow-lg">
                    {needsRetry && <RetryEmail quoteId={quote.id} />}
                    {canWork && ["sent", "declined", "expired"].includes(quote.status) && <NewVersion quoteId={quote.id} />}
                    {quote.status === "sent" && staff.role === "ceo" && <a href="#record-acceptance" className="text-sm font-semibold hover:text-crimson">Record acceptance</a>}
                    {quote.status === "sent" && canWork && <a href="#customer-declined" className="text-sm font-semibold hover:text-crimson">Record declined</a>}
                    {quote.enquiry_id && <Link href={routes.ceo.enquiry(quote.enquiry_id)} className="text-sm font-semibold hover:text-crimson">Open original enquiry</Link>}
                    {quote.supersedes_id && <Link href={routes.ceo.quote(quote.supersedes_id)} className="text-sm font-semibold hover:text-crimson">Open previous version</Link>}
                  </div>
                </details>
              )}
              {draft && (
                <details className="relative">
                  <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-[#cfd3d8] bg-white px-2.5 text-xs font-semibold [&::-webkit-details-marker]:hidden">
                    More <span aria-hidden className="text-xs">⌄</span>
                  </summary>
                  <div className="absolute right-0 top-full z-30 mt-1 grid min-w-56 gap-2 rounded-md border border-platinum bg-white p-3 text-charcoal shadow-lg">
                    {canWork && <PreviewQuoteAction quoteId={quote.id} canPreview={issues.length === 0} />}
                    {canWork && issues.includes("This discount needs CEO approval.") && <DiscountApprovalAction quoteId={quote.id} />}
                  </div>
                </details>
              )}
            </div>
          </div>
        </div>

        <div className="grid items-start gap-2 min-[1100px]:grid-cols-[minmax(0,1.58fr)_minmax(290px,1fr)]">
          <div className="grid content-start gap-2">
            <Card style={quoteCardStyle} className="p-2">
              <h2 className="border-l-[3px] border-crimson pl-2 font-display text-sm font-semibold">Vehicle Details</h2>
              <div className="mt-1.5 grid items-center gap-3 min-[1100px]:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
                <MailVehiclePhoto
                  src={vehicleImages.primary?.url ?? null}
                  alt={vehicleImages.primary?.alt || vehicleTitle(vehicle)}
                  make={vehicle.make ?? "Vehicle"}
                  model={vehicle.model ?? ""}
                  aspect="quotation"
                />
                <div className="flex flex-col justify-center">
                  <dl className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 text-[11px] leading-tight sm:text-xs">
                    <dt className="text-slate">Make:</dt><dd>{vehicle.make || "Not specified"}</dd>
                    <dt className="text-slate">Model:</dt><dd>{vehicle.model || "Not specified"}</dd>
                    <dt className="text-slate">Year:</dt><dd>{vehicle.year}</dd>
                    <dt className="text-slate">Trim:</dt><dd>{vehicle.trim || "Not specified"}</dd>
                    <dt className="text-slate">Reference:</dt><dd className="font-mono">{vehicle.stock_number}</dd>
                    <dt className="text-slate">Price:</dt><dd className="font-semibold">{money(vehicle.price_cents)}</dd>
                  </dl>
                  <Link href={routes.vehicle(vehicle.slug)} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex w-fit items-center gap-1.5 rounded-md border border-[#cfd3d8] px-2 py-1 text-[10px] font-semibold hover:border-charcoal">
                    View Vehicle Listing
                    <span aria-hidden>→</span>
                  </Link>
                </div>
              </div>
            </Card>

            <Card id="shipping-details" style={quoteCardStyle} className="p-2">
              <h2 className="flex items-center gap-1.5 border-l-[3px] border-crimson pl-2 font-display text-sm font-semibold">
                <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
                </svg>
                Shipping Details
              </h2>
              {editable ? (
                <div className="mt-2">
                  <HeaderForm key={quote.revision} quote={quote} destinations={destinations ?? []} formId="quote-header-form" showSaveButton={false} />
                </div>
              ) : (
                <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-medium">Country</span>
                    <span className="relative block">
                      <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                        <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
                      </svg>
                      <select aria-label="Country" disabled defaultValue={destination?.country ?? ""} className="h-9 w-full appearance-none rounded-md border border-[#dfe2e7] bg-[#f8f9fa] pl-9 pr-8 text-xs text-charcoal opacity-100">
                        <option>{destination?.country ?? "To confirm"}</option>
                      </select>
                      <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute right-3 top-1/2 h-3 w-3 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2"><path d="m4 6 4 4 4-4" /></svg>
                    </span>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-medium">Port</span>
                    <span className="relative block">
                      <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-2.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 3v15m-4-7 4 4 4-4M5 18a7 3 0 0 0 14 0M3 21h18" />
                      </svg>
                      <select aria-label="Port" disabled defaultValue={destination?.id ?? ""} className="h-9 w-full appearance-none rounded-md border border-[#dfe2e7] bg-[#f8f9fa] pl-9 pr-8 text-xs text-charcoal opacity-100">
                        <option value={destination?.id ?? ""}>{destination?.port ?? "To confirm"}</option>
                      </select>
                      <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute right-3 top-1/2 h-3 w-3 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2"><path d="m4 6 4 4 4-4" /></svg>
                    </span>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-medium">Shipping Method</span>
                    <span className="relative block">
                      <select aria-label="Shipping Method" disabled className="h-9 w-full appearance-none rounded-md border border-[#dfe2e7] bg-[#f8f9fa] px-3 pr-8 text-xs text-charcoal opacity-100">
                        <option>{shippingMethod}</option>
                      </select>
                      <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute right-3 top-1/2 h-3 w-3 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="2"><path d="m4 6 4 4 4-4" /></svg>
                    </span>
                  </label>
                </div>
              )}
              {quote.destination_confirmed_at && (
                <p className="mt-2 text-[10px] text-slate">Destination confirmed {formatDate(quote.destination_confirmed_at)}</p>
              )}
            </Card>

            <Card style={quoteCardStyle} className="p-2">
              <div className="flex items-center justify-between gap-3">
                <h2 className="border-l-[3px] border-crimson pl-2 font-display text-sm font-semibold">Quotation Summary</h2>
                {editable && <AddLineForm quoteId={quote.id} position={lines.length} />}
              </div>
              <div role="table" aria-label="Quotation cost breakdown" className="mt-2 overflow-x-auto rounded-md border border-[#e1e4e8]">
                <div className="min-w-[440px]">
                  <div role="row" className="grid grid-cols-[minmax(160px,1.8fr)_minmax(78px,0.85fr)_minmax(88px,1fr)_40px] items-center gap-2 border-b border-[#dfe2e7] bg-[#f3f4f6] px-2 py-1.5 text-[10px] font-semibold sm:text-[11px]">
                    <span role="columnheader">Description</span>
                    <span role="columnheader" className="text-right">Price (USD)</span>
                    <span role="columnheader" className="text-right">Total (USD)</span>
                    <span role="columnheader" className="text-center">Action</span>
                  </div>
                  {regularLines.map((line) => (
                    <LineRow
                      key={`${line.id}-${quote.revision}`}
                      quoteId={quote.id}
                      line={line}
                      calculatedAmountCents={amountByLineId.get(line.id)}
                      editable={editable}
                    />
                  ))}
                  <div role="row" className="grid grid-cols-[minmax(160px,1.8fr)_minmax(78px,0.85fr)_minmax(88px,1fr)_40px] items-center gap-2 border-b border-platinum bg-[#f8f9fa] px-2 py-1.5 text-[11px] sm:text-xs">
                    <span role="cell" className="col-span-2 font-semibold">Subtotal</span>
                    <span role="cell" className="text-right font-semibold tabular">{tableMoney(totals.subtotalCents)}</span>
                    <span role="cell" />
                  </div>
                  {discountLines.map((line) => (
                    <LineRow
                      key={`${line.id}-${quote.revision}`}
                      quoteId={quote.id}
                      line={line}
                      calculatedAmountCents={amountByLineId.get(line.id)}
                      editable={editable}
                    />
                  ))}
                  {totals.discountCents > 0 && discountLines.length === 0 && (
                    <div role="row" className="grid grid-cols-[minmax(160px,1.8fr)_minmax(78px,0.85fr)_minmax(88px,1fr)_40px] items-center gap-2 border-b border-platinum bg-[#fbebed] px-2 py-1.5 text-[11px] text-crimson sm:text-xs">
                      <span role="cell" className="col-span-2">Discount</span>
                      <span role="cell" className="text-right tabular">−{tableMoney(totals.discountCents)}</span>
                      <span role="cell" />
                    </div>
                  )}
                  <div role="row" className="grid grid-cols-[minmax(160px,1.8fr)_minmax(78px,0.85fr)_minmax(88px,1fr)_40px] items-center gap-2 bg-crimson px-2 py-1.5 text-[11px] font-bold text-white sm:text-xs">
                    <span role="cell" className="col-span-2">Total Payable</span>
                    <span role="cell" className="text-right tabular">{tableMoney(totals.totalCents)}</span>
                    <span role="cell" />
                  </div>
                </div>
              </div>
            </Card>

            <div className="grid gap-2 min-[1100px]:grid-cols-2">
              <Card style={quoteCardStyle} className="p-2">
                <details>
                  <summary className="list-none cursor-pointer border-l-[3px] border-crimson pl-2 [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold">Payment &amp; Terms</span>
                      <span aria-hidden className="text-xs text-slate">⌄</span>
                    </span>
                    <span className="mt-1 block text-[10px] text-slate">International bank transfer or Zelle</span>
                    <span className="block text-[10px] text-slate">Validity: {validityPeriodDays} Days</span>
                  </summary>
                  <dl className="mt-2 grid gap-1 border-t border-platinum pt-2 text-[10px]">
                    <div><dt className="inline font-semibold">Special Terms: </dt><dd className="inline whitespace-pre-wrap text-slate">{quote.not_included}</dd></div>
                    <div className="text-slate">Prices are in USD. Refer to the quotation PDF for payment instructions.</div>
                  </dl>
                </details>
              </Card>
              <Card style={quoteCardStyle} className="p-2">
                <details>
                  <summary className="list-none cursor-pointer border-l-[3px] border-crimson pl-2 [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold">Contact Information</span>
                      <span aria-hidden className="text-xs text-slate">⌄</span>
                    </span>
                    <span className="mt-1 block text-[10px]">{customer.name}</span>
                    <span className="block break-all text-[10px] text-slate">{customer.email}</span>
                  </summary>
                  <dl className="mt-2 grid grid-cols-[92px_1fr] gap-x-2 gap-y-1 border-t border-platinum pt-2 text-[10px]">
                    <dt className="font-semibold">Phone / WhatsApp</dt><dd>{customer.whatsapp || "Not provided"}</dd>
                    <dt className="font-semibold">Notes</dt><dd className="whitespace-pre-wrap">{quote.customer_note || "None provided."}</dd>
                  </dl>
                </details>
              </Card>
            </div>

            <Card style={quoteCardStyle} className="p-2">
              <h2 className="border-l-[3px] border-crimson pl-2 font-display text-sm font-semibold">Charges in the customer&apos;s country</h2>
              <p className="mt-1 text-xs text-slate">Estimates paid locally. Never added to the total. Raptors does not calculate import duty.</p>
              <div className="mt-3 border-t border-platinum">
                {local.map((charge) => (
                  <LocalRow key={`${charge.id}-${quote.revision}`} quoteId={quote.id} charge={charge} editable={editable} />
                ))}
                {local.length === 0 && !editable && <p className="py-3 text-sm text-slate">None listed.</p>}
              </div>
              {editable && <AddLocalForm quoteId={quote.id} position={local.length} />}
            </Card>
          </div>

          <aside className="grid content-start gap-3">
            <Card style={quoteCardStyle} className="overflow-hidden rounded-md border-0 bg-[#1d2023] p-1.5 text-white shadow-none xl:sticky xl:top-[58px]">
                <div className="flex items-center justify-between px-2 py-1.5">
                  <h2 className="font-display text-sm font-semibold">PDF Preview</h2>
                  <div className="flex items-center gap-1">
                    <a href={pdfHref} download={`${quote.number ?? `Q-${quote.id}`}.pdf`} aria-label="Download quotation PDF" title="Download PDF" className="grid h-8 w-8 place-items-center rounded-md bg-white/10 hover:bg-white/20">
                      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10 3v9m0 0 3-3m-3 3-3-3M4 13v4h12v-4" />
                      </svg>
                    </a>
                    <a href={pdfHref} target="_blank" rel="noreferrer" aria-label="Open quotation PDF in a new tab" title="Open PDF" className="grid h-8 w-8 place-items-center rounded-md bg-white/10 hover:bg-white/20">
                      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M11 3h6v6M17 3l-8 8M15 11v5H4V5h5" />
                      </svg>
                    </a>
                  </div>
                </div>
                <div className="overflow-hidden rounded-md bg-white">
                  <iframe title="Quotation PDF" src={`${pdfHref}?r=${quote.revision}`} className="h-[76vh] max-h-[840px] min-h-[500px] w-full bg-white" />
                </div>
            </Card>

            {draft && (
              <Card className="p-4">
                <h2 className="font-display text-base font-semibold">Before sending</h2>
                {issues.length > 0 ? (
                  <ul className="mt-3 grid gap-2">
                    {issues.map((problem) => (
                      <li key={problem} className="flex gap-2 text-sm">
                        <Chip tone="warning">Fix</Chip>
                        <span>{problem}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-success">Ready to preview.</p>
                )}
                {canWork && <p className="mt-3 text-xs text-slate">Use Preview and Send above to continue.</p>}
              </Card>
            )}

            {!draft && (
              <Card className="grid gap-3 p-4">
                <h2 className="font-display text-base font-semibold">Issued</h2>
                <dl className="grid gap-2 text-sm">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate">Number</dt>
                    <dd className="font-mono font-semibold">{quote.number}</dd>
                  </div>
                  {quote.sent_at && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate">Sent</dt>
                      <dd>{formatDate(quote.sent_at)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate">Valid until</dt>
                    <dd>{formatDate(quote.valid_until)}</dd>
                  </div>
                  {quote.accepted_on && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate">Accepted</dt>
                      <dd>
                        {formatDate(quote.accepted_on)}, {quote.acceptance_method ? ACCEPTANCE_METHOD_LABEL[quote.acceptance_method].toLowerCase() : ""}
                      </dd>
                    </div>
                  )}
                  {order && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate">Order</dt>
                      <dd>
                        <Link href={routes.ceo.order(order.id)} className="font-semibold underline underline-offset-4">
                          {order.reference ?? "Open order"}
                        </Link>
                      </dd>
                    </div>
                  )}
                  {quote.invoice_status === "to_prepare" && !order && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate">Invoice</dt>
                      <dd><Chip tone="warning">To prepare</Chip></dd>
                    </div>
                  )}
                  {quote.invoice_status === "issued" && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate">Invoice</dt>
                      <dd><Chip tone="success">Issued</Chip></dd>
                    </div>
                  )}
                  {quote.declined_reason && (
                    <div>
                      <dt className="text-slate">Declined</dt>
                      <dd>{quote.declined_reason}</dd>
                    </div>
                  )}
                </dl>
              </Card>
            )}

            {quote.status === "sent" && staff.role === "ceo" && (
              <Card id="record-acceptance" className="p-4">
                <h2 className="mb-3 font-display text-base font-semibold">Record acceptance</h2>
                <p className="mb-4 text-sm text-slate">Customers accept by email, WhatsApp, phone or in person. The website never accepts for them.</p>
                <AcceptanceForm quoteId={quote.id} today={today} />
              </Card>
            )}
            {quote.status === "sent" && canWork && (
              <Card id="customer-declined" className="p-4">
                <h2 className="mb-3 font-display text-base font-semibold">Customer declined</h2>
                <DeclineForm quoteId={quote.id} />
              </Card>
            )}

            {email && (
              <Card className="overflow-hidden p-0">
                <div className="border-b border-platinum px-4 py-3">
                  <h2 className="font-display text-base font-semibold">Email preview</h2>
                  <p className="text-xs text-slate">To {customer.email} · Subject: {email.subject} · The PDF is attached.</p>
                </div>
                <iframe title="Email preview" srcDoc={email.html} sandbox="" className="h-[620px] w-full bg-white" />
              </Card>
            )}

            {canWork && (emails ?? []).length > 0 && (
              <Card className="p-4">
                <h2 className="font-display text-base font-semibold">Emails</h2>
                <ul className="mt-3 grid gap-3">
                  {(emails ?? []).map((notification) => (
                    <li key={notification.id} className="text-sm">
                      <Chip tone={notification.status === "sent" ? "success" : notification.status === "held" ? "warning" : "brand"}>
                        {notification.status === "sent" ? "Sent" : notification.status === "held" ? "Held" : "Failed"}
                      </Chip>{" "}
                      {notification.subject}
                      <span className="block text-xs text-slate">
                        To {notification.to_email} · {formatDate(notification.at)}
                      </span>
                      {notification.error && <span className="block text-xs text-crimson">{notification.error}</span>}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </aside>
        </div>
      </div>
    </CeoShell>
  );
}
