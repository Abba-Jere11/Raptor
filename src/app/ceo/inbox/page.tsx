import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Chip, StatusChip } from "@/components/ui/Chip";
import { DataTable } from "@/components/ui/Table";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/format";
import { ORDER_STATUS_LABEL, PAYMENT_KIND_LABEL } from "@/lib/orders";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_KIND_LABEL, QUOTE_STATUS_LABEL, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Inbox" };

type Category = "all" | "enquiries" | "vehicle_requests" | "quotes" | "orders" | "payments";

const CATEGORIES: { value: Category; label: string }[] = [
  { value: "all", label: "All inbox" },
  { value: "enquiries", label: "Enquiries" },
  { value: "vehicle_requests", label: "Vehicle requests" },
  { value: "quotes", label: "Quotations" },
  { value: "orders", label: "Orders" },
  { value: "payments", label: "Payments" },
];

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  const requested = (await searchParams).category ?? "all";
  const category: Category = CATEGORIES.some((item) => item.value === requested)
    ? (requested as Category)
    : "all";
  const supabase = await createClient();

  const [{ data: enquiries }, { data: quotes }, { data: orders }, { data: payments }] = await Promise.all([
    supabase.from("enquiries").select("id,reference,kind,subject,status,customer_id,vehicle_id,created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("quotes").select("id,number,status,customer_id,vehicle_id,revision,created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("orders").select("id,reference,status,customer_id,vehicle_id,total_cents,created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("payments").select("id,order_id,kind,amount_cents,received_on,recorded_at").order("recorded_at", { ascending: false }).limit(100),
  ]);

  let vehicleRequests: Array<{ id: string; reference: string; name: string; make: string; model: string; status: string; created_at: string }> = [];
  try {
    const dynamicDb = supabase as unknown as {
      from: (table: string) => { select: (columns: string) => { order: (column: string, options: { ascending: boolean }) => { limit: (count: number) => Promise<{ data: unknown[] | null }> } } };
    };
    const result = await dynamicDb
      .from("vehicle_requests")
      .select("id,reference,name,make,model,status,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    vehicleRequests = (result.data ?? []) as typeof vehicleRequests;
  } catch {
    vehicleRequests = [];
  }

  const customerIds = [
    ...(enquiries ?? []).map((row) => row.customer_id),
    ...(quotes ?? []).map((row) => row.customer_id),
    ...(orders ?? []).map((row) => row.customer_id),
  ].filter((id, index, ids) => id && ids.indexOf(id) === index);
  const vehicleIds = [
    ...(enquiries ?? []).flatMap((row) => row.vehicle_id ? [row.vehicle_id] : []),
    ...(quotes ?? []).map((row) => row.vehicle_id),
    ...(orders ?? []).map((row) => row.vehicle_id),
  ].filter((id, index, ids) => id && ids.indexOf(id) === index);
  const [{ data: customers }, { data: vehicles }] = await Promise.all([
    customerIds.length
      ? supabase.from("customers").select("id,name,email").in("id", customerIds)
      : Promise.resolve({ data: [] }),
    vehicleIds.length
      ? supabase.from("vehicles").select("id,year,make,model,trim,stock_number").in("id", vehicleIds)
      : Promise.resolve({ data: [] }),
  ]);
  const customerById = new Map((customers ?? []).map((customer) => [customer.id, customer]));
  const vehicleById = new Map((vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]));

  const counts = {
    all: (enquiries?.length ?? 0) + vehicleRequests.length + (quotes?.length ?? 0) + (orders?.length ?? 0) + (payments?.length ?? 0),
    enquiries: enquiries?.length ?? 0,
    vehicle_requests: vehicleRequests.length,
    quotes: quotes?.length ?? 0,
    orders: orders?.length ?? 0,
    payments: payments?.length ?? 0,
  };

  const canViewPayments = staff.role === "ceo" || staff.role === "finance";
  const canViewEnquiries = staff.role === "ceo" || staff.role === "sales";
  const categoryHref = (value: Category) => value === "all" ? routes.ceo.inbox : `${routes.ceo.inbox}?category=${value}`;

  return (
    <CeoShell title="Inbox" active="All Inbox" role={staff.role}>
      <div>
        <p className="max-w-2xl text-sm text-slate">Customer enquiries and transaction records requiring attention, organised in one inbox.</p>
        <nav aria-label="Inbox categories" className="mt-5 flex flex-wrap gap-2">
          {CATEGORIES.filter((item) => {
            if (item.value === "payments") return canViewPayments;
            if (item.value === "enquiries" || item.value === "vehicle_requests") return canViewEnquiries;
            return true;
          }).map((item) => (
            <Link
              key={item.value}
              href={categoryHref(item.value)}
              aria-current={category === item.value ? "page" : undefined}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-medium ${
                category === item.value
                  ? "border-charcoal bg-charcoal text-white"
                  : "border-silver bg-white text-charcoal hover:border-charcoal"
              }`}
            >
              {item.label}
              <span className={`text-xs font-bold ${category === item.value ? "text-white/70" : "text-slate"}`}>{counts[item.value]}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {canViewEnquiries && (
            <Card className="p-4">
              <p className="eyebrow">Enquiries</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular">{counts.enquiries}</p>
              <Link href={routes.ceo.enquiries} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Open</Link>
            </Card>
          )}
          {canViewEnquiries && (
            <Card className="p-4">
              <p className="eyebrow">Vehicle requests</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular">{counts.vehicle_requests}</p>
              <Link href={`${routes.ceo.inbox}?category=vehicle_requests`} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Open</Link>
            </Card>
          )}
          <Card className="p-4">
            <p className="eyebrow">Quotations</p>
            <p className="mt-2 font-display text-2xl font-semibold tabular">{counts.quotes}</p>
            <Link href={routes.ceo.quotes} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Open</Link>
          </Card>
          <Card className="p-4">
            <p className="eyebrow">Orders</p>
            <p className="mt-2 font-display text-2xl font-semibold tabular">{counts.orders}</p>
            <Link href={routes.ceo.orders} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Open</Link>
          </Card>
          {canViewPayments && (
            <Card className="p-4">
              <p className="eyebrow">Payments</p>
              <p className="mt-2 font-display text-2xl font-semibold tabular">{counts.payments}</p>
              <Link href={routes.ceo.payments} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Open</Link>
            </Card>
          )}
        </div>

        {category === "all" && (
          <DataTable
            caption="Recent customer inbox records"
            rowKey={(row) => row.id}
            rows={[
              ...(canViewEnquiries ? (enquiries ?? []).slice(0, 25).map((row) => ({
                id: `enquiry-${row.id}`,
                reference: row.reference,
                category: "Enquiry",
                description: row.subject ?? ENQUIRY_KIND_LABEL[row.kind],
                customer: customerById.get(row.customer_id)?.name ?? "Customer",
                date: row.created_at,
                href: routes.ceo.enquiry(row.id),
                status: ENQUIRY_STATUS_LABEL[row.status],
              })) : []),
              ...(vehicleRequests.slice(0, 25).map((row) => ({
                id: `vehicle-request-${row.id}`,
                reference: row.reference,
                category: "Vehicle request",
                description: `${row.make} ${row.model}`,
                customer: row.name,
                date: row.created_at,
                href: `${routes.ceo.inbox}?category=vehicle_requests`,
                status: row.status,
              }))),
              ...(quotes ?? []).slice(0, 25).map((row) => ({
                id: `quote-${row.id}`,
                reference: row.number ?? `Draft v${row.revision}`,
                category: "Quotation",
                description: row.vehicle_id && vehicleById.get(row.vehicle_id) ? vehicleTitle(vehicleById.get(row.vehicle_id)!) : "Quotation",
                customer: customerById.get(row.customer_id)?.name ?? "Customer",
                date: row.created_at,
                href: routes.ceo.quote(row.id),
                status: QUOTE_STATUS_LABEL[row.status],
              })),
              ...(orders ?? []).slice(0, 25).map((row) => ({
                id: `order-${row.id}`,
                reference: row.reference ?? "Order",
                category: "Order",
                description: row.vehicle_id ? vehicleTitle(vehicleById.get(row.vehicle_id)!) : "Order",
                customer: customerById.get(row.customer_id)?.name ?? "Customer",
                date: row.created_at,
                href: routes.ceo.order(row.id),
                status: ORDER_STATUS_LABEL[row.status],
              })),
              ...(canViewPayments ? (payments ?? []).slice(0, 25).map((row) => ({
                id: `payment-${row.id}`,
                reference: row.order_id,
                category: "Payment",
                description: `${formatMoney({ cents: row.amount_cents, currency: "USD" })} USD`,
                customer: "Payment record",
                date: row.recorded_at,
                href: routes.ceo.payments,
                status: PAYMENT_KIND_LABEL[row.kind],
              })) : []),
            ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 100)}
            columns={[
              { key: "category", header: "Category", render: (row) => <Chip tone="outline">{row.category}</Chip> },
              { key: "record", header: "Record", render: (row) => <Link href={row.href} className="hover:underline"><span className="block font-mono text-sm font-semibold">{row.reference}</span><span className="text-xs text-slate">{row.description}</span></Link> },
              { key: "customer", header: "Customer", render: (row) => row.customer },
              { key: "when", header: "Received", render: (row) => formatDate(row.date) },
              { key: "status", header: "Status", render: (row) => <StatusChip status={row.status} /> },
            ]}
          />
        )}

        {category !== "all" && (
          <Card className="mt-6 p-6">
            <p className="font-display text-lg font-semibold">{CATEGORIES.find((item) => item.value === category)?.label}</p>
            <p className="mt-2 text-sm text-slate">
              Open the existing {CATEGORIES.find((item) => item.value === category)?.label.toLowerCase()} page to manage records and preserve the original workflow.
            </p>
            <Link
              href={category === "enquiries" ? routes.ceo.enquiries : category === "quotes" ? routes.ceo.quotes : category === "orders" ? routes.ceo.orders : category === "payments" ? routes.ceo.payments : `${routes.ceo.inbox}?category=vehicle_requests`}
              className="mt-4 inline-block text-sm font-semibold underline underline-offset-4"
            >
              Open records
            </Link>
          </Card>
        )}
      </div>
    </CeoShell>
  );
}
