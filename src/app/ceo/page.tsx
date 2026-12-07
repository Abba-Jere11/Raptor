import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { BusinessActivityChart } from "@/components/portal/BusinessActivityChart";
import { BusinessOverviewChart } from "@/components/portal/BusinessOverviewChart";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import {
  buildActivityPoints,
  createActivityBuckets,
  dashboardPeriod,
  enquiryCategoryCounts,
  type ActivityPoint,
  type DashboardPeriod,
} from "@/lib/ceo-dashboard";
import type { EnquiryStatus } from "@/lib/db/types";
import { enquiryCategory } from "@/lib/enquiries";
import { formatDate, formatMoney } from "@/lib/format";
import { ENQUIRY_STATUS_LABEL, QUOTE_STATUS_LABEL } from "@/lib/quotes";
import { ORDER_STATUS_LABEL, PAYMENT_KIND_LABEL } from "@/lib/orders";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO Dashboard" };

type QueryRows<T> = { data: T[] | null; error: { message: string } | null };
type QueryCount = { count: number | null; error: { message: string } | null };

async function loadRows<T>(
  read: () => PromiseLike<QueryRows<T>>,
  label: string,
  enabled = true,
): Promise<T[]> {
  if (!enabled) return [];
  const { data, error } = await read();
  if (error) throw new Error(`Could not load ${label}: ${error.message}`);
  return data ?? [];
}

async function collectRows<T>(
  readPage: (from: number, to: number) => PromiseLike<QueryRows<T>>,
  label: string,
  enabled = true,
): Promise<T[]> {
  if (!enabled) return [];
  const result: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await readPage(from, from + 999);
    if (error) throw new Error(`Could not load ${label}: ${error.message}`);
    result.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return result;
  }
}

function countValue(result: QueryCount, label: string) {
  if (result.error) throw new Error(`Could not load ${label}: ${result.error.message}`);
  return result.count ?? 0;
}

function shortDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function statusStyle(status: string) {
  const normalized = status.toLowerCase();
  if (["new", "pending", "expired", "cancelled"].some((value) => normalized.includes(value))) {
    return "border-[#efc5ca] bg-[#fbe8ea] text-crimson";
  }
  if (["draft", "previewed", "awaiting"].some((value) => normalized.includes(value))) {
    return "border-[#e8d4a9] bg-[#fff4db] text-[#7a4d00]";
  }
  if (["recorded", "confirmed", "paid", "closed", "approved"].some((value) => normalized.includes(value))) {
    return "border-[#c6e1d0] bg-[#e3f2e8] text-[#1d6b3f]";
  }
  return "border-platinum bg-[#f7f8f8] text-slate";
}

function MetricIcon({ kind }: { kind: string }) {
  const paths: Record<string, string> = {
    enquiries: "M3 5h18v14H3zM3 6l9 7 9-7",
    vehicle: "M3 13l2-6h14l2 6v6h-3v-2H6v2H3zM5 13h14M7 16h.01M17 16h.01",
    quotation: "M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h7",
    order: "M4 7h16l-1 14H5L4 7zM8 7V5a4 4 0 0 1 8 0v2",
    balance: "M3 5h18v14H3zM3 9h18M7 15h4",
  };
  const colors: Record<string, string> = {
    enquiries: "border-[#efc5ca] bg-[#fbe8ea] text-crimson",
    vehicle: "border-[#dfe1e3] bg-[#eef0f1] text-charcoal",
    quotation: "border-[#efc5ca] bg-[#fbe8ea] text-crimson",
    order: "border-[#dfd4e9] bg-[#f2edf8] text-[#765b96]",
    balance: "border-[#dfe1e3] bg-[#eef0f1] text-charcoal",
  };
  return (
    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border ${colors[kind]}`}>
      <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={paths[kind]} />
      </svg>
    </span>
  );
}

function MiniTrend({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values);
  if (max === 0 || values.length < 2) return null;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 84;
    const y = 22 - (value / max) * 18;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg aria-label="Actual record activity during the selected period" role="img" viewBox="0 0 84 24" className="h-6 w-[84px]">
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ActivityIcon({ activity }: { activity: string }) {
  const kind = activity.toLowerCase();
  const path = kind.includes("payment")
    ? "M3 5h18v14H3zM3 9h18M7 15h4"
    : kind.includes("quotation") || kind.includes("quote")
      ? "M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h7"
      : kind.includes("order")
        ? "M4 7h16l-1 14H5L4 7zM8 7V5a4 4 0 0 1 8 0v2"
        : kind.includes("vehicle") || kind.includes("sourcing")
          ? "M3 13l2-6h14l2 6v6h-3v-2H6v2H3zM5 13h14"
          : "M3 5h18v14H3zM3 6l9 7 9-7";
  return (
    <span className="grid h-5 w-5 place-items-center text-slate">
      <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </span>
  );
}

function QuickActionIcon({ kind }: { kind: string }) {
  const paths: Record<string, string> = {
    enquiries: "M3 5h18v14H3zM3 6l9 7 9-7",
    vehicle: "M3 13l2-6h14l2 6v6h-3v-2H6v2H3zM5 13h14M7 16h.01M17 16h.01",
    quotation: "M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h7",
    order: "M4 7h16l-1 14H5L4 7zM8 7V5a4 4 0 0 1 8 0v2",
    payment: "M3 5h18v14H3zM3 9h18M7 15h4",
    shipment: "M3 6h12v12H3zM15 10h4l3 3v5h-7z",
  };
  return (
    <span className="grid h-6 w-6 place-items-center text-white/85">
      <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={paths[kind] ?? paths.enquiries} />
      </svg>
    </span>
  );
}

function RecentActivityPanel({ activity }: { activity: ActivityItem[] }) {
  return (
    <section className="min-w-0 rounded-panel border border-platinum bg-white p-4 shadow-soft sm:p-5" aria-labelledby="recent-activity-heading">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="recent-activity-heading" className="border-l-[3px] border-crimson pl-3 font-serif text-xl font-semibold">Recent Activity</h2>
        <Link href={routes.ceo.inbox} className="shrink-0 text-xs font-semibold text-crimson hover:underline">View All <span aria-hidden>→</span></Link>
      </div>
      {activity.length ? (
        <>
          <div className="hidden grid-cols-[78px_22px_minmax(110px,1fr)_minmax(100px,0.9fr)_minmax(130px,1.3fr)_auto] gap-2 border-b border-platinum bg-[#f7f8f8] px-2 py-2 text-[10px] font-semibold text-slate md:grid">
            <span>Time</span><span aria-hidden></span><span>Activity</span><span>Customer</span><span>Details</span><span>Status</span>
          </div>
          <div className="divide-y divide-platinum">
            {activity.map((item) => (
              <Link key={item.id} href={item.href} className="grid grid-cols-[62px_20px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-1 py-2.5 hover:bg-[#fafafa] md:grid-cols-[78px_22px_minmax(110px,1fr)_minmax(100px,0.9fr)_minmax(130px,1.3fr)_auto] md:gap-2 md:px-2">
                <time className="text-[10px] text-slate">{shortDateTime(item.date)}</time>
                <ActivityIcon activity={item.activity} />
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-semibold">{item.activity}</span>
                  <span className="block truncate text-[10px] text-slate md:hidden">{item.customer}</span>
                </span>
                <span className="hidden truncate text-[11px] md:block">{item.customer}</span>
                <span className="hidden min-w-0 truncate text-[10px] text-slate md:block" title={`${item.reference} · ${item.details}`}>
                  <span className="font-mono text-charcoal">{item.reference}</span>
                  {item.details ? ` · ${item.details}` : ""}
                </span>
                <span className={`justify-self-end whitespace-nowrap rounded-full border px-2 py-0.5 text-[9px] ${statusStyle(item.status)}`}>{item.status}</span>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <div className="rounded-md border border-dashed border-platinum px-4 py-8 text-center">
          <p className="text-sm font-semibold">No recent records</p>
          <p className="mt-1 text-xs text-slate">Activity will appear here as business records are created.</p>
        </div>
      )}
    </section>
  );
}

function AttentionPanel({ attention }: { attention: AttentionItem[] }) {
  return (
    <section className="rounded-panel border border-platinum bg-white p-4 shadow-soft sm:p-5" aria-labelledby="attention-heading">
      <div>
        <h2 id="attention-heading" className="border-l-[3px] border-crimson pl-3 font-serif text-xl font-semibold">Attention Required</h2>
        <p className="mt-1 text-[11px] text-slate">Based on real enquiry, quotation and approval statuses.</p>
      </div>
      {attention.length ? (
        <ul className="mt-3 grid gap-x-4 sm:grid-cols-2 xl:grid-cols-4">
          {attention.map((item) => (
            <li key={item.id} className="border-b border-platinum last:border-0">
              <Link href={item.href} className="flex gap-2.5 py-3">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.tone === "red" ? "bg-crimson" : item.tone === "amber" ? "bg-[#bd8133]" : "bg-slate"}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold leading-4">{item.title}</span>
                    <span className={`shrink-0 text-[9px] font-semibold uppercase tracking-wide ${item.tone === "red" ? "text-crimson" : "text-slate"}`}>{item.label}</span>
                  </span>
                  <span className="mt-1 block truncate text-[11px]">{item.details}</span>
                  <span className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate">
                    <span className="truncate font-mono">{item.reference}</span>
                    <time className="shrink-0">{shortDateTime(item.date)}</time>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-3 rounded-md border border-dashed border-platinum px-4 py-6 text-center">
          <p className="text-sm font-semibold">Nothing currently flagged</p>
          <p className="mt-1 text-xs text-slate">No records currently meet the attention conditions available to your role.</p>
        </div>
      )}
    </section>
  );
}

type ActivityItem = {
  id: string;
  date: string;
  activity: string;
  customer: string;
  reference: string;
  details: string;
  status: string;
  href: string;
};

type ActivitySeriesKey = "enquiries" | "sourcing" | "quotations" | "orders";
type DashboardMetric = {
  key: string;
  label: string;
  value: number;
  href: string;
  footnote: string;
  icon: string;
  seriesKey?: ActivitySeriesKey;
};

type AttentionItem = {
  id: string;
  date: string;
  title: string;
  details: string;
  reference: string;
  href: string;
  tone: "red" | "amber" | "slate";
  label: string;
};

const OPEN_ENQUIRY_STATUSES: EnquiryStatus[] = ["new", "contacted", "quoted", "negotiating"];
const OPEN_ORDER_STATUSES = [
  "awaiting_deposit",
  "deposit_received",
  "paid_in_full",
  "preparing_documents",
  "export_in_progress",
  "shipped",
  "arrived",
] as const;
const enquiryCategoryHref = (category: string) => `${routes.ceo.enquiries}?category=${category}`;

export default async function CeoDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  const supabase = await createClient();
  const period: DashboardPeriod = dashboardPeriod((await searchParams).period);
  const canViewEnquiries = staff.role === "ceo" || staff.role === "sales";
  const canViewOrders = staff.role === "ceo" || staff.role === "finance";
  const canViewPayments = staff.role === "ceo" || staff.role === "finance";
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const sevenDaysIso = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [
    totalEnquiriesResult,
    totalVehiclesResult,
    categoryRows,
    preparedQuotesResult,
    sentQuotesResult,
    activeOrdersResult,
    balanceOrdersResult,
  ] = await Promise.all([
    canViewEnquiries
      ? supabase.from("enquiries").select("id", { count: "exact", head: true })
      : Promise.resolve({ count: 0, error: null }),
    supabase.from("vehicles").select("id", { count: "exact", head: true })
      .eq("is_mock", false).in("status", ["draft", "submitted", "approved", "available", "reserved"]),
    collectRows(
      (from, to) => supabase.from("enquiries").select("created_at,kind,subject,source_path,vehicle_id")
        .order("id").range(from, to),
      "enquiry categories",
      canViewEnquiries,
    ),
    supabase.from("quotes").select("id", { count: "exact", head: true }).in("status", ["draft", "previewed"]),
    supabase.from("quotes").select("id", { count: "exact", head: true }).eq("status", "sent").gte("valid_until", todayIso),
    canViewOrders
      ? supabase.from("orders").select("id", { count: "exact", head: true }).in("status", OPEN_ORDER_STATUSES)
      : Promise.resolve({ count: 0, error: null }),
    canViewPayments
      ? supabase.from("orders").select("id", { count: "exact", head: true }).gt("balance_cents", 0).in("status", OPEN_ORDER_STATUSES)
      : Promise.resolve({ count: 0, error: null }),
  ]);
  const totalEnquiries = countValue(totalEnquiriesResult, "enquiry count");
  const totalVehicles = countValue(totalVehiclesResult, "current inventory count");
  const categoryCounts = enquiryCategoryCounts(categoryRows);
  const activeQuotes = countValue(preparedQuotesResult, "prepared quotation count") + countValue(sentQuotesResult, "sent quotation count");
  const activeOrders = canViewOrders ? countValue(activeOrdersResult, "active order count") : null;
  const balanceOrders = canViewPayments ? countValue(balanceOrdersResult, "outstanding order balance count") : null;

  const buckets = createActivityBuckets(period);
  const rangeStart = buckets[0].start;
  const rangeEnd = buckets[buckets.length - 1].end;
  const [chartEnquiries, chartQuotes, chartOrders] = await Promise.all([
    collectRows(
      (from, to) => supabase.from("enquiries").select("created_at,kind,subject,source_path,vehicle_id")
        .gte("created_at", rangeStart).lt("created_at", rangeEnd).order("created_at").range(from, to),
      "enquiry activity",
      canViewEnquiries,
    ),
    collectRows(
      (from, to) => supabase.from("quotes").select("created_at")
        .gte("created_at", rangeStart).lt("created_at", rangeEnd).order("created_at").range(from, to),
      "quotation activity",
    ),
    collectRows(
      (from, to) => supabase.from("orders").select("created_at")
        .gte("created_at", rangeStart).lt("created_at", rangeEnd).order("created_at").range(from, to),
      "order activity",
      canViewOrders,
    ),
  ]);
  const activityPoints: ActivityPoint[] = buildActivityPoints(buckets, chartEnquiries, chartQuotes, chartOrders);
  const visibleSeries = [
    ...(canViewEnquiries ? ["enquiries", "sourcing"] : []),
    "quotations",
    ...(canViewOrders ? ["orders"] : []),
  ];

  const [recentEnquiries, recentQuotes, recentOrders, recentPayments, newEnquiries, attentionQuotes, expiringQuotes, expiredQuotes, sentPastValidityQuotes, approvals, sentQuotesForOrder] = await Promise.all([
    loadRows(
      () => supabase.from("enquiries").select("id,reference,kind,subject,source_path,vehicle_id,status,customer_id,vehicle_snapshot,message,created_at")
        .order("created_at", { ascending: false }).limit(8),
      "recent enquiries",
      canViewEnquiries,
    ),
    loadRows(
      () => supabase.from("quotes").select("id,number,status,revision,customer_id,created_at,updated_at,sent_at,valid_until")
        .order("updated_at", { ascending: false }).limit(8),
      "recent quotations",
    ),
    loadRows(
      () => supabase.from("orders").select("id,reference,status,customer_id,created_at,updated_at,balance_cents")
        .order("created_at", { ascending: false }).limit(8),
      "recent orders",
      canViewOrders,
    ),
    loadRows(
      () => supabase.from("payments").select("id,order_id,kind,amount_cents,recorded_at")
        .order("recorded_at", { ascending: false }).limit(8),
      "recent payments",
      canViewPayments,
    ),
    loadRows(
      () => supabase.from("enquiries").select("id,reference,kind,subject,source_path,vehicle_id,customer_id,created_at")
        .in("status", OPEN_ENQUIRY_STATUSES).is("first_response_at", null)
        .order("created_at", { ascending: true }).limit(5),
      "unanswered enquiries requiring a response",
      canViewEnquiries,
    ),
    loadRows(
      () => supabase.from("quotes").select("id,number,status,customer_id,created_at,updated_at")
        .in("status", ["draft", "previewed"]).order("updated_at", { ascending: true }).limit(4),
      "draft quotations",
    ),
    loadRows(
      () => supabase.from("quotes").select("id,number,status,customer_id,valid_until,sent_at")
        .eq("status", "sent").gte("valid_until", todayIso).lte("valid_until", sevenDaysIso)
        .order("valid_until", { ascending: true }).limit(4),
      "quotations approaching expiry",
    ),
    loadRows(
      () => supabase.from("quotes").select("id,number,status,customer_id,valid_until")
        .eq("status", "expired").order("valid_until", { ascending: false }).limit(4),
      "expired quotations",
    ),
    loadRows(
      () => supabase.from("quotes").select("id,number,status,customer_id,valid_until")
        .eq("status", "sent").lt("valid_until", todayIso).order("valid_until", { ascending: false }).limit(4),
      "sent quotations past validity",
    ),
    loadRows(
      () => supabase.from("approval_requests").select("id,type,summary,requested_at")
        .eq("status", "pending").order("requested_at", { ascending: true }).limit(4),
      "pending approvals",
      staff.role === "ceo",
    ),
    loadRows(
      () => supabase.from("quotes").select("id")
        .eq("status", "sent").gte("valid_until", todayIso).order("updated_at", { ascending: false }).limit(1),
      "quotation acceptance workflow",
      staff.role === "ceo",
    ),
  ]);

  const paymentOrderIds = [...new Set(recentPayments.map((payment) => payment.order_id))];
  const paymentOrders = paymentOrderIds.length && canViewPayments
    ? await loadRows(
      () => supabase.from("orders").select("id,reference,customer_id").in("id", paymentOrderIds),
      "payment order references",
    )
    : [];
  const customerIds = [...new Set([
    ...recentEnquiries.map((row) => row.customer_id),
    ...recentQuotes.map((row) => row.customer_id),
    ...recentOrders.map((row) => row.customer_id),
    ...paymentOrders.map((row) => row.customer_id),
    ...newEnquiries.map((row) => row.customer_id),
    ...attentionQuotes.map((row) => row.customer_id),
    ...expiringQuotes.map((row) => row.customer_id),
    ...expiredQuotes.map((row) => row.customer_id),
    ...sentPastValidityQuotes.map((row) => row.customer_id),
  ])];
  const customers = customerIds.length
    ? await loadRows(() => supabase.from("customers").select("id,name").in("id", customerIds), "customer names")
    : [];
  const customerById = new Map(customers.map((customer) => [customer.id, customer.name]));
  const customerName = (id: string) => customerById.get(id) ?? "Customer details unavailable";
  const paymentOrderById = new Map(paymentOrders.map((order) => [order.id, order]));

  const activity: ActivityItem[] = [
    ...recentEnquiries.map((row) => {
      const category = enquiryCategory(row);
      const activityLabel = row.kind === "quote_request"
        ? "Quote request received"
        : category === "sourcing"
          ? "Vehicle sourcing request received"
          : category === "vehicle"
            ? "Vehicle enquiry received"
            : "General enquiry received";
      return {
        id: `enquiry-${row.id}`,
        date: row.created_at,
        activity: activityLabel,
        customer: customerName(row.customer_id),
        reference: row.reference,
        details: row.vehicle_snapshot ?? row.subject ?? row.message ?? "Customer submission",
        status: ENQUIRY_STATUS_LABEL[row.status],
        href: routes.ceo.enquiry(row.id),
      };
    }),
    ...recentQuotes.map((row) => ({
      id: `quote-${row.id}`,
      date: row.sent_at && row.status === "sent" ? row.sent_at : row.updated_at,
      activity: row.status === "sent" ? "Quotation sent" : "Quotation updated",
      customer: customerName(row.customer_id),
      reference: row.number ?? `Draft v${row.revision}`,
      details: `${QUOTE_STATUS_LABEL[row.status]} · version ${row.revision}`,
      status: QUOTE_STATUS_LABEL[row.status],
      href: routes.ceo.quote(row.id),
    })),
    ...recentOrders.map((row) => ({
      id: `order-${row.id}`,
      date: row.created_at,
      activity: "Order created",
      customer: customerName(row.customer_id),
      reference: row.reference ?? "Order",
      details: ORDER_STATUS_LABEL[row.status],
      status: ORDER_STATUS_LABEL[row.status],
      href: routes.ceo.order(row.id),
    })),
    ...recentPayments.map((row) => {
      const order = paymentOrderById.get(row.order_id);
      return {
        id: `payment-${row.id}`,
        date: row.recorded_at,
        activity: "Payment recorded",
        customer: order ? customerName(order.customer_id) : "Customer details unavailable",
        reference: order?.reference ?? "Payment",
        details: `${formatMoney({ cents: row.amount_cents, currency: "USD" })} USD · ${PAYMENT_KIND_LABEL[row.kind]}`,
        status: "Recorded",
        href: order ? routes.ceo.order(order.id) : routes.ceo.payments,
      };
    }),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 8);

  const attention: AttentionItem[] = [
    ...approvals.map((row) => ({
      id: `approval-${row.id}`,
      date: row.requested_at,
      title: "Approval pending",
      details: row.summary,
      reference: row.type.replaceAll("_", " "),
      href: routes.ceo.approvals,
      tone: "red" as const,
      label: "Pending",
    })),
    ...newEnquiries.map((row) => {
      const category = enquiryCategory(row);
      const categoryLabel = row.kind === "quote_request"
        ? "Quote request"
        : category === "sourcing"
          ? "Vehicle sourcing request"
          : category === "vehicle"
            ? "Vehicle enquiry"
            : "General enquiry";
      return {
        id: `new-enquiry-${row.id}`,
        date: row.created_at,
        title: `New ${categoryLabel.toLowerCase()}`,
        details: customerName(row.customer_id),
        reference: row.reference,
        href: routes.ceo.enquiry(row.id),
        tone: "red" as const,
        label: "New",
      };
    }),
    ...attentionQuotes.map((row) => ({
      id: `draft-quote-${row.id}`,
      date: row.updated_at,
      title: "Quotation needs preparation",
      details: customerName(row.customer_id),
      reference: row.number ?? "Quotation draft",
      href: routes.ceo.quote(row.id),
      tone: "slate" as const,
      label: QUOTE_STATUS_LABEL[row.status],
    })),
    ...expiringQuotes.map((row) => ({
      id: `expiring-quote-${row.id}`,
      date: row.valid_until,
      title: "Sent quotation nearing expiry",
      details: customerName(row.customer_id),
      reference: row.number ?? "Quotation",
      href: routes.ceo.quote(row.id),
      tone: "amber" as const,
      label: `Expires ${formatDate(row.valid_until)}`,
    })),
    ...expiredQuotes.map((row) => ({
      id: `expired-quote-${row.id}`,
      date: row.valid_until,
      title: "Quotation expired",
      details: customerName(row.customer_id),
      reference: row.number ?? "Quotation",
      href: routes.ceo.quote(row.id),
      tone: "red" as const,
      label: "Expired",
    })),
    ...sentPastValidityQuotes.map((row) => ({
      id: `sent-expired-quote-${row.id}`,
      date: row.valid_until,
      title: "Sent quotation past validity",
      details: customerName(row.customer_id),
      reference: row.number ?? "Quotation",
      href: routes.ceo.quote(row.id),
      tone: "red" as const,
      label: "Expired",
    })),
  ].sort((a, b) => {
    const toneOrder = { red: 0, amber: 1, slate: 2 };
    return toneOrder[a.tone] - toneOrder[b.tone] || Date.parse(a.date) - Date.parse(b.date);
  }).slice(0, 8);

  const metrics: DashboardMetric[] = [
    ...(canViewEnquiries ? [
      { key: "enquiries", label: "Total Enquiries", value: totalEnquiries, href: `${routes.ceo.enquiries}?status=all`, footnote: "All received enquiries", icon: "enquiries", seriesKey: "enquiries" as const },
    ] : []),
    { key: "vehicles", label: "Total Vehicles", value: totalVehicles, href: routes.ceo.vehicles, footnote: "Current inventory · excluding sold and withdrawn", icon: "vehicle" },
    ...(activeOrders !== null ? [{ key: "orders", label: "Active Orders", value: activeOrders, href: routes.ceo.orders, footnote: "In-progress orders", icon: "order", seriesKey: "orders" as const }] : []),
    { key: "quotations", label: "Active Quotations", value: activeQuotes, href: routes.ceo.quotes, footnote: "In progress · draft, previewed or valid", icon: "quotation", seriesKey: "quotations" },
  ];

  const enquiryToReply = newEnquiries[0];
  const quoteRequest = newEnquiries.find((enquiry) => enquiry.kind === "quote_request");
  const orderQuoteId = sentQuotesForOrder[0]?.id;
  const quickActions = staff.role === "ceo"
    ? [
        { label: "Compose Email", detail: "Reply to an unanswered enquiry", href: enquiryToReply ? routes.ceo.enquiry(enquiryToReply.id) : `${routes.ceo.enquiries}?status=open`, icon: "enquiries" },
        { label: "Create Vehicle Request", detail: "Open the vehicle sourcing request form", href: `${routes.home}#enquiry`, icon: "vehicle" },
        { label: "Prepare Quotation", detail: "Open an unanswered quote request", href: quoteRequest ? routes.ceo.enquiry(quoteRequest.id) : `${enquiryCategoryHref("quote")}&status=open`, icon: "quotation" },
        { label: "Create Order", detail: "Record acceptance on a sent quotation", href: orderQuoteId ? routes.ceo.quote(orderQuoteId) : routes.ceo.quotes, icon: "order" },
        { label: "Add Vehicle", detail: "Create a vehicle inventory record", href: routes.ceo.vehicleNew, icon: "vehicle" },
      ]
    : staff.role === "sales"
      ? [
          { label: "Compose Email", detail: "Reply to an unanswered enquiry", href: enquiryToReply ? routes.ceo.enquiry(enquiryToReply.id) : `${routes.ceo.enquiries}?status=open`, icon: "enquiries" },
          { label: "Create Vehicle Request", detail: "Open the vehicle sourcing request form", href: `${routes.home}#enquiry`, icon: "vehicle" },
          { label: "Prepare Quotation", detail: "Open an unanswered quote request", href: quoteRequest ? routes.ceo.enquiry(quoteRequest.id) : `${enquiryCategoryHref("quote")}&status=open`, icon: "quotation" },
        ]
      : [
          { label: "Review Orders", detail: "Open the order workflow", href: routes.ceo.orders, icon: "order" },
          { label: "Payments", detail: "Review outstanding balances", href: routes.ceo.payments, icon: "payment" },
          { label: "Quotations", detail: "Review quotation records", href: routes.ceo.quotes, icon: "quotation" },
          { label: "Shipments", detail: "Review shipment records", href: routes.ceo.shipments, icon: "shipment" },
        ];

  return (
    <CeoShell
      title="CEO Dashboard"
      description="Operational overview and business performance."
      largeTitle
      active="Home"
    >
      <div className="space-y-4">
        <section aria-label="Raptors Auto Group" className="relative isolate h-[104px] overflow-hidden rounded-xl border border-[#1b1d20] bg-charcoal shadow-soft sm:h-[164px]">
          <Image
            src="/home/hero-showroom.webp"
            alt=""
            fill
            priority
            sizes="(min-width: 1280px) 1400px, 100vw"
            className="object-cover object-[center_56%]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/75 to-black/5" />
          <span aria-hidden className="absolute -left-10 top-0 h-full w-44 -skew-x-[28deg] border-r-2 border-crimson bg-crimson/80" />
          <span aria-hidden className="absolute left-30 top-0 h-full w-12 -skew-x-[28deg] border-r border-crimson/70 bg-black/70" />
          <div className="absolute inset-y-0 left-24 flex flex-col justify-center sm:left-44">
            <h2 className="font-serif text-xl font-semibold text-white sm:text-3xl">Raptors Auto Group</h2>
            <p className="mt-1 text-[8px] font-semibold tracking-[0.24em] text-white/85 sm:text-[10px] sm:tracking-[0.32em]">EXCEPTIONAL VEHICLES. WORLDWIDE.</p>
            <span className="mt-3 h-px w-12 bg-crimson" />
          </div>
        </section>

        <section aria-label="Executive metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => (
            <Link key={metric.key} href={metric.href} className="group flex min-h-[108px] items-center gap-3 rounded-xl border border-[#e1e3e5] bg-white px-3.5 py-3 shadow-soft transition-colors hover:border-[#b7bcc2]">
              <MetricIcon kind={metric.icon} />
              <span className="min-w-0 flex-1">
                <span className="flex items-end justify-between gap-2">
                  <span className="font-serif text-3xl font-semibold leading-none tabular-nums">{metric.value.toLocaleString("en-US")}</span>
                  {metric.seriesKey && (
                    <MiniTrend
                      values={activityPoints.map((point) => point[metric.seriesKey!])}
                      color={metric.icon === "sourcing" ? "#68717B" : metric.icon === "order" ? "#8C6D54" : "#C62838"}
                    />
                  )}
                </span>
                <span className="mt-1.5 block truncate text-[12px] font-medium">{metric.label}</span>
                <span className="mt-0.5 block truncate text-[9px] text-slate">{metric.footnote}</span>
              </span>
            </Link>
          ))}
        </section>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(320px,0.98fr)]">
          <BusinessActivityChart points={activityPoints} period={period} visibleSeries={visibleSeries} />
          <section aria-labelledby="actions-heading" className="flex flex-col rounded-xl border border-[#191b1e] bg-charcoal p-4 text-white shadow-soft sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="actions-heading" className="border-l-[3px] border-crimson pl-3 font-serif text-xl font-semibold">Quick Actions</h2>
              </div>
              <Link href={routes.ceo.inbox} aria-label="Open all recent business activity" className="grid h-7 w-7 place-items-center rounded-full border border-crimson text-crimson hover:bg-crimson hover:text-white">
                <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M4 10h12M10 4l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
            <ul className="mt-4 grid flex-1 grid-cols-2 gap-2.5 [grid-auto-rows:minmax(60px,1fr)]">
              {quickActions.map((action, index) => (
                <li key={action.label} className={`min-h-0 ${quickActions.length === 5 && index === 4 ? "col-span-2" : ""}`}>
                  <Link href={action.href} title={action.detail} className="group flex h-full min-h-[60px] flex-col items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.035] px-2 py-2 text-center transition-colors hover:border-white/25 hover:bg-white/[0.08]">
                    <QuickActionIcon kind={action.icon} />
                    <span className="text-[11px] font-medium leading-tight">{action.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(320px,0.98fr)]">
          <RecentActivityPanel activity={activity} />
          <BusinessOverviewChart
            counts={{
              ...categoryCounts,
            }}
            total={totalEnquiries}
            activeQuotes={activeQuotes}
            activeOrders={activeOrders}
            balanceOrders={balanceOrders}
            canViewEnquiries={canViewEnquiries}
          />
        </div>
        <AttentionPanel attention={attention} />
      </div>
    </CeoShell>
  );
}
