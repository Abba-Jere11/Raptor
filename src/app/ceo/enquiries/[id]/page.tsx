import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Chip, StatusChip } from "@/components/ui/Chip";
import { CeoShell } from "@/components/portal/CeoShell";
import { NoteForm, PrepareQuoteForm, StatusForm } from "@/app/ceo/enquiries/EnquiryControls";
import { ReplyForm } from "@/app/ceo/enquiries/ReplyForm";
import { requireStaff } from "@/lib/auth";
import type { EnquiryEvent, NotificationLogEntry } from "@/lib/db/types";
import { formatDate, formatMoney } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/permissions";
import {
  ENQUIRY_KIND_LABEL,
  ENQUIRY_STATUS_LABEL,
  QUOTE_STATUS_LABEL,
  destinationLabel,
  vehicleTitle,
} from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { loadVehicleEmailImages } from "@/lib/media/cover";
import { customerEmailFooter } from "@/lib/email/send";
import { ENQUIRY_CATEGORY_LABEL, enquiryCategory, isEnquiryCategory, SOURCING_FIELDS } from "@/lib/enquiries";

export const metadata: Metadata = { title: "CEO · Enquiry" };

const CONTACT_LABEL = { email: "Email", whatsapp: "WhatsApp", phone: "Phone" } as const;

function when(at: string) {
  return new Date(at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function eventText(e: EnquiryEvent, names: Map<string, string>): string {
  const who = e.actor_id ? names.get(e.actor_id) ?? "Staff" : "Website";
  if (e.kind === "received") return "Received from the website";
  if (e.kind === "status") return `${who} moved it from ${e.from_status ? ENQUIRY_STATUS_LABEL[e.from_status] : "?"} to ${e.to_status ? ENQUIRY_STATUS_LABEL[e.to_status] : "?"}`;
  if (e.kind === "assigned") return `${who} changed the owner${e.note ? `: ${e.note}` : ""}`;
  if (e.kind === "quote") return `${who}: ${e.note ?? "Quotation activity"}`;
  return `${who} added a note`;
}

function emailStatus(n: NotificationLogEntry) {
  if (n.status === "sent") return <Chip tone="success">Sent</Chip>;
  if (n.status === "held") return <Chip tone="warning">Held</Chip>;
  return <Chip tone="brand">Failed</Chip>;
}

export default async function EnquiryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; q?: string; owner?: string; kind?: string; category?: string; from?: string }>;
}) {
  const { staff } = await requireStaff(["ceo", "sales"]);
  const { id } = await params;
  const context = await searchParams;
  const returnParams = new URLSearchParams();
  for (const key of ["status", "q", "owner", "kind", "category", "from"] as const) {
    const value = context[key];
    if (value && !(key === "status" && value === "open")) returnParams.set(key, value);
  }
  const returnQuery = returnParams.toString();
  const returnHref = `${routes.ceo.enquiries}${returnQuery ? `?${returnQuery}` : ""}`;
  const supabase = await createClient();
  const { data: enquiry, error: enquiryError } = await supabase.from("enquiries").select("*").eq("id", id).maybeSingle();
  if (enquiryError) throw new Error(`Could not load enquiry: ${enquiryError.message}`);
  if (!enquiry) notFound();
  const admin = createAdminClient();

  const category = enquiryCategory(enquiry);
  const sourcingResult = category === "sourcing"
    ? await supabase.from("enquiry_sourcing_details").select("*").eq("enquiry_id", id).maybeSingle()
    : null;
  if (sourcingResult?.error) throw new Error(`Could not load sourcing details: ${sourcingResult.error.message}`);
  const sourcing = sourcingResult?.data;

  const [customerResult, vehicleResult, eventsResult, peopleResult, emailsResult, communicationsResult, quotesResult, destinationsResult] =
    await Promise.all([
      supabase.from("customers").select("*").eq("id", enquiry.customer_id).maybeSingle(),
      enquiry.vehicle_id ? supabase.from("vehicles").select("*").eq("id", enquiry.vehicle_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      supabase.from("enquiry_events").select("*").eq("enquiry_id", id).order("at", { ascending: true }),
      supabase.from("staff_users").select("id, name, role, status"),
      supabase.from("notification_log").select("*").eq("enquiry_id", id).order("at", { ascending: false }),
      admin.from("customer_communications").select("*").eq("enquiry_id", id).order("created_at", { ascending: false }),
      supabase.from("quotes").select("*").eq("enquiry_id", id).order("created_at", { ascending: false }),
      supabase.from("destinations").select("*").order("country").order("port"),
    ]);
  const failed = customerResult.error ?? vehicleResult.error ?? eventsResult.error ?? peopleResult.error ??
    emailsResult.error ?? communicationsResult.error ?? quotesResult.error ?? destinationsResult.error;
  if (failed) throw new Error(`Could not load enquiry information: ${failed.message}`);
  const { data: customer } = customerResult;
  const { data: vehicle } = vehicleResult;
  const { data: events } = eventsResult;
  const { data: people } = peopleResult;
  const { data: emails } = emailsResult;
  const { data: communications } = communicationsResult;
  const { data: quotes } = quotesResult;
  const { data: destinations } = destinationsResult;
  const names = new Map((people ?? []).map((p) => [p.id, p.name]));
  const owners = (people ?? []).filter((p) => p.status === "active" && (p.role === "ceo" || p.role === "sales"));
  const destination = (destinations ?? []).find((d) => d.id === enquiry.destination_id) ?? null;
  const [vehicleImages, emailFooter] = await Promise.all([
    vehicle ? loadVehicleEmailImages(vehicle.id, env.siteUrl) : Promise.resolve({ primary: null, additional: [] }),
    customerEmailFooter(),
  ]);
  const vehicleImageUrl = vehicleImages.primary?.url ?? null;
  const canPrepare = Boolean(vehicle) && vehicle?.status === "available" && !["won", "lost", "spam"].includes(enquiry.status);
  const canChooseSourcingVehicle = Boolean(sourcing) && !enquiry.vehicle_id && !["won", "lost", "spam"].includes(enquiry.status);
  const sourcingVehicles: { id: string; label: string }[] = [];
  if (canChooseSourcingVehicle) {
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from("vehicles").select("id,year,make,model,trim,stock_number")
        .eq("status", "available").eq("is_mock", false).order("id").range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not load vehicles for sourcing quotation: ${error.message}`);
      sourcingVehicles.push(...data.map((item) => ({ id: item.id, label: `${vehicleTitle(item)} (${item.stock_number})` })));
      if (data.length < pageSize) break;
    }
  }

  return (
    <CeoShell
      title={customer?.name ?? "Enquiry"}
      active={ENQUIRY_CATEGORY_LABEL[isEnquiryCategory(context.category) ? context.category : category]}
      role={staff.role}
      actions={
        <Link href={returnHref} className="text-sm font-semibold underline underline-offset-4">
          Back to enquiries
        </Link>
      }
    >
      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm text-slate">
        <Link href={returnHref} className="font-semibold text-charcoal hover:underline">Inbox / Enquiries</Link>
        <span aria-hidden>/</span>
        <span className="font-mono text-charcoal">{enquiry.reference}</span>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div>
          <p className="font-display text-2xl font-semibold">{customer?.name ?? "Customer"}</p>
          <p className="mt-1 font-mono text-sm text-slate">{enquiry.reference}</p>
        </div>
        <StatusChip status={ENQUIRY_STATUS_LABEL[enquiry.status]} />
        <Chip tone="outline">{ENQUIRY_KIND_LABEL[enquiry.kind]}</Chip>
        {category === "general" && <Chip tone="outline">{enquiry.source_path === "/contact" ? "Contact" : "General Enquiry"}</Chip>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid content-start gap-6">
          <Card className="p-6">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold">{enquiry.reference}</span>
              <StatusChip status={ENQUIRY_STATUS_LABEL[enquiry.status]} />
              <Chip tone="outline">{ENQUIRY_KIND_LABEL[enquiry.kind]}</Chip>
              {enquiry.first_response_at
                ? <Chip tone="success">Replied</Chip>
                : <Chip tone="brand">Awaiting response</Chip>}
            </p>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-slate">Email</dt>
                <dd className="font-medium break-all">{customer?.email}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate">WhatsApp</dt>
                <dd className="font-medium">{customer?.whatsapp ?? "Not given"}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate">Prefers</dt>
                <dd className="font-medium">{CONTACT_LABEL[enquiry.preferred_contact]}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate">Ship to</dt>
                <dd className="font-medium">{destination ? destinationLabel(destination) : enquiry.destination_other || "Not given"}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate">Received</dt>
                <dd className="font-medium">{when(enquiry.created_at)}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate">From page</dt>
                <dd className="font-mono text-sm">{enquiry.source_path ?? "Unknown"}</dd>
              </div>
            </dl>
            {enquiry.subject && (
              <div className="mt-6 border-t border-platinum pt-5">
                <p className="text-sm text-slate">Subject</p>
                <p className="mt-1 font-medium">{enquiry.subject}</p>
              </div>
            )}
            {enquiry.vehicle_snapshot && (
              <div className="mt-6 border-t border-platinum pt-5">
                <p className="text-sm text-slate">Vehicle at enquiry</p>
                <p className="mt-1 font-medium">{enquiry.vehicle_snapshot}{enquiry.vehicle_stock_snapshot ? ` (${enquiry.vehicle_stock_snapshot})` : ""}</p>
              </div>
            )}
            {sourcing && SOURCING_FIELDS.some(([key]) => sourcing[key]) && (
              <div className="mt-6 border-t border-platinum pt-5">
                <p className="text-sm text-slate">Vehicle sourcing requirements</p>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                  {SOURCING_FIELDS.map(([key, label]) => sourcing[key] && (
                    <div key={key}>
                      <dt className="text-sm text-slate">{label}</dt>
                      <dd className="whitespace-pre-wrap font-medium">{sourcing[key]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {enquiry.message && (
              <div className="mt-6 border-t border-platinum pt-5">
                <p className="text-sm text-slate">Message</p>
                <p className="mt-1 whitespace-pre-wrap">{enquiry.message}</p>
              </div>
            )}
          </Card>

          {vehicle && (
            <Card className="overflow-hidden p-0">
              {vehicleImageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={vehicleImageUrl} alt={vehicleTitle(vehicle)} className="aspect-[16/7] w-full object-cover" />
              )}
              <div className="flex flex-wrap items-center justify-between gap-4 p-6">
                <div>
                  <p className="eyebrow text-slate">Vehicle</p>
                  <Link href={routes.ceo.vehicle(vehicle.id)} className="mt-1 block font-display text-xl font-semibold hover:underline">
                    {vehicleTitle(vehicle)}
                  </Link>
                  <p className="mt-1 font-mono text-xs text-slate">{vehicle.stock_number}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular">{formatMoney({ cents: vehicle.price_cents, currency: "USD" })} USD</p>
                  <StatusChip status={STATUS_LABEL[vehicle.status] ?? vehicle.status} />
                </div>
              </div>
            </Card>
          )}

          {(quotes ?? []).length > 0 && (
            <Card className="p-6">
              <h2 className="font-display text-base font-semibold">Quotations</h2>
              <ul className="mt-3 divide-y divide-platinum">
                {(quotes ?? []).map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-4 py-3">
                    <Link href={routes.ceo.quote(q.id)} className="font-mono text-sm font-semibold hover:underline">
                      {q.number ?? `Draft, version ${q.revision}`}
                    </Link>
                    <StatusChip status={QUOTE_STATUS_LABEL[q.status]} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="font-display text-base font-semibold">Communication history</h2>
            {(communications ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-slate">No manual customer emails recorded for this enquiry.</p>
            ) : (
              <ul className="mt-3 divide-y divide-platinum">
                {(communications ?? []).map((communication) => (
                  <li key={communication.id} className="grid gap-1 py-3">
                    <details>
                      <summary className="cursor-pointer list-none">
                        <p className="flex flex-wrap items-center gap-2">
                          <Chip tone={communication.status === "sent" ? "success" : communication.status === "failed" ? "brand" : "warning"}>
                            {communication.status === "sent" ? "Manual email sent" : communication.status === "failed" ? "Manual email failed" : "Manual email pending"}
                          </Chip>
                          <span className="text-sm font-medium">{communication.subject}</span>
                        </p>
                        <p className="mt-1 text-xs text-slate">
                          To {communication.to_email} · {when(communication.sent_at ?? communication.created_at)}
                        </p>
                      </summary>
                      <p className="mt-3 whitespace-pre-wrap text-sm text-charcoal">{communication.text_body}</p>
                      {communication.error && <p className="mt-2 text-xs text-crimson">{communication.error}</p>}
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="font-display text-base font-semibold">Template emails</h2>
            {(emails ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-slate">No emails recorded for this enquiry.</p>
            ) : (
              <ul className="mt-3 divide-y divide-platinum">
                {(emails ?? []).map((n) => (
                  <li key={n.id} className="grid gap-1 py-3">
                    <p className="flex flex-wrap items-center gap-2">
                      {emailStatus(n)}
                      <span className="text-sm font-medium">{n.subject}</span>
                    </p>
                    <p className="text-xs text-slate">
                      To {n.to_email} · {when(n.at)} · {n.template_key}
                      {n.template_version ? ` v${n.template_version}` : ""}
                    </p>
                    {n.error && <p className="text-xs text-crimson">{n.error}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="font-display text-base font-semibold">History</h2>
            <ol className="mt-3 grid gap-3">
              {(events ?? []).map((e) => (
                <li key={e.id} className="border-l-2 border-platinum pl-4">
                  <p className="text-sm font-medium">{eventText(e, names)}</p>
                  {e.kind === "note" && e.note && <p className="mt-1 whitespace-pre-wrap text-sm">{e.note}</p>}
                  <p className="text-xs text-slate">{when(e.at)}</p>
                </li>
              ))}
            </ol>
            <div className="mt-6 border-t border-platinum pt-5">
              <NoteForm id={enquiry.id} />
            </div>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card className="p-6">
            <h2 className="mb-4 font-display text-base font-semibold">Status and owner</h2>
            <StatusForm id={enquiry.id} status={enquiry.status} owner={enquiry.assigned_to} staff={owners} />
          </Card>
          <Card className="p-6">
            <h2 className="mb-4 font-display text-base font-semibold">Reply by Email</h2>
            {customer?.email && (
              <ReplyForm
                id={enquiry.id}
                recipient={customer.email}
                defaultSubject={enquiry.subject ? `Re: ${enquiry.subject}` : `Re: ${enquiry.reference}`}
                siteUrl={env.siteUrl}
                customerName={customer.name}
                vehicleTitle={vehicle ? vehicleTitle(vehicle) : null}
                vehicleReference={vehicle?.stock_number ?? null}
                vehiclePrice={vehicle ? `${formatMoney({ cents: vehicle.price_cents, currency: "USD" }, { cents: vehicle.price_cents % 100 !== 0 })}` : null}
                vehicleStatus={vehicle ? STATUS_LABEL[vehicle.status] ?? vehicle.status : null}
                vehicleImageUrl={vehicleImageUrl}
                vehicleGalleryImages={vehicleImages.additional}
                vehicleUrl={vehicle ? `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(vehicle.slug)}` : null}
                footer={emailFooter}
              />
            )}
            {customer?.whatsapp && (
              <a href={`https://wa.me/${customer.whatsapp.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer" className="mt-4 inline-flex h-10 items-center rounded-full border border-silver px-4 text-sm font-semibold text-charcoal">
                Open WhatsApp
              </a>
            )}
            {enquiry.kind === "quote_request" && (
              <div className="border-t border-platinum pt-4">
                {canPrepare ? (
                  <PrepareQuoteForm id={enquiry.id} destinations={destinations ?? []} initialDestination={enquiry.destination_id} />
                ) : (
                  <p className="text-sm text-slate">A quotation needs an available vehicle and an open enquiry.</p>
                )}
              </div>
            )}
          </Card>

          {(quotes ?? []).length === 0 && enquiry.kind !== "quote_request" && (
            <Card className="p-6">
              <h2 className="mb-2 font-display text-base font-semibold">Prepare quotation</h2>
              {canPrepare || (canChooseSourcingVehicle && sourcingVehicles.length > 0) ? (
                <PrepareQuoteForm id={enquiry.id} destinations={destinations ?? []} initialDestination={enquiry.destination_id}
                  vehicles={canChooseSourcingVehicle ? sourcingVehicles : undefined} />
              ) : (
                <p className="text-sm text-slate">{canChooseSourcingVehicle ? "Add an available vehicle before preparing a sourcing quotation." : "A quotation is not required unless the CEO chooses to prepare one."}</p>
              )}
            </Card>
          )}
          <p className="text-xs text-slate">Received {formatDate(enquiry.created_at)}. Customer messages cannot be edited.</p>
        </div>
      </div>
    </CeoShell>
  );
}
