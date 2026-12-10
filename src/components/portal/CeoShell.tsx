import { CeoPortalFrame } from "@/components/portal/CeoPortalFrame";
import { requireStaff } from "@/lib/auth";
import { ACTIVE_ORDER_STATUSES, enquiryAttentionCategory, isUnansweredEnquiry, pendingEnquiryCounts, quoteNeedsAttention, shipmentNeedsAttention } from "@/lib/ceo-dashboard";
import { dashboardNotificationKey, type DashboardNotification } from "@/lib/ceo-notifications";
import type {
  ApprovalRequest,
  Enquiry,
  Order,
  Shipment,
  VehicleRequest,
} from "@/lib/db/types";
import { formatMoney } from "@/lib/format";
import { ORDER_STATUS_LABEL } from "@/lib/orders";
import { ceoNav } from "@/lib/portals";
import type { CeoBadgeCounts } from "@/lib/portals";
import { QUOTE_STATUS_LABEL } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { deadlineFlag } from "@/lib/shipments";
import { createClient } from "@/lib/supabase/server";

type QueryRows<T> = { data: T[] | null; error: { message: string } | null };

async function collectRows<T>(
  readPage: (from: number, to: number) => PromiseLike<QueryRows<T>>,
  label: string,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await readPage(from, from + 999);
    if (error) throw new Error(`Could not load ${label}: ${error.message}`);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 1000) return rows;
  }
}

function shipmentDescription(shipment: Pick<Shipment, "reference" | "stage" | "delayed" | "delay_reason" | "vessel_cutoff_at">, now: Date) {
  if (shipment.delayed) return `Delayed shipment · ${shipment.delay_reason || shipment.reference}`;
  const flag = deadlineFlag(shipment.vessel_cutoff_at, shipment.stage, now.getTime());
  if (flag === "missed") return "72-hour export filing deadline missed";
  if (flag === "soon") return "72-hour export filing deadline approaching";
  return "No shipment activity recorded for at least 3 days";
}

export async function CeoShell({
  title,
  description,
  largeTitle,
  active,
  actions,
  quotationDashboard,
  children,
}: {
  title: string;
  description?: string;
  largeTitle?: boolean;
  active: string;
  actions?: React.ReactNode;
  quotationDashboard?: boolean;
  children: React.ReactNode;
  role?: "ceo" | "administrator" | "sales" | "finance";
}) {
  const { staff } = await requireStaff();
  const supabase = await createClient();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const soonThrough = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const canViewEnquiries = staff.role === "ceo" || staff.role === "sales";
  const canViewOrders = staff.role === "ceo" || staff.role === "finance";
  const enabledApprovals = staff.role === "ceo";

  const [approvals, enquiries, vehicleRequests, quotes, orders, shipments] = await Promise.all([
    enabledApprovals
      ? collectRows(
          (from, to) => supabase.from("approval_requests").select("id,type,summary,requested_at,status")
            .eq("status", "pending").order("requested_at", { ascending: false }).range(from, to),
          "pending approval notifications",
        )
      : Promise.resolve([] as Pick<ApprovalRequest, "id" | "type" | "summary" | "requested_at" | "status">[]),
    canViewEnquiries
      ? collectRows(
          (from, to) => supabase.from("enquiries").select("id,reference,kind,subject,source_path,vehicle_id,status,first_response_at,created_at")
            .in("status", ["new", "contacted", "quoted", "negotiating"]).is("first_response_at", null)
            .order("created_at", { ascending: false }).range(from, to),
          "unanswered enquiry notifications",
        )
      : Promise.resolve([] as Pick<Enquiry, "id" | "reference" | "kind" | "subject" | "source_path" | "vehicle_id" | "status" | "first_response_at" | "created_at">[]),
    canViewEnquiries
      ? collectRows(
          (from, to) => supabase.from("vehicle_requests").select("id,reference,name,make,model,status,created_at")
            .eq("status", "new").order("created_at", { ascending: false }).range(from, to),
          "vehicle request notifications",
        )
      : Promise.resolve([] as Pick<VehicleRequest, "id" | "reference" | "name" | "make" | "model" | "status" | "created_at">[]),
    collectRows(
      (from, to) => supabase.from("quotes").select("id,number,status,valid_until,updated_at")
        .in("status", ["draft", "previewed", "sent", "expired"]).order("updated_at", { ascending: false }).range(from, to),
      "quotation notifications",
    ),
    canViewOrders
      ? collectRows(
          (from, to) => supabase.from("orders").select("id,reference,status,balance_cents,updated_at,created_at")
            .in("status", ACTIVE_ORDER_STATUSES).order("updated_at", { ascending: false }).range(from, to),
          "active order notifications",
        )
      : Promise.resolve([] as Pick<Order, "id" | "reference" | "status" | "balance_cents" | "updated_at" | "created_at">[]),
    collectRows(
      (from, to) => supabase.from("shipments").select("id,reference,stage,delayed,delay_reason,last_activity_at,vessel_cutoff_at")
        .order("last_activity_at", { ascending: false }).range(from, to),
      "shipment notifications",
    ),
  ]);

  const pendingEnquiries = enquiries.filter(isUnansweredEnquiry);
  const enquiryBadges = pendingEnquiryCounts(pendingEnquiries);
  const activeOrders = orders.filter((order) => ACTIVE_ORDER_STATUSES.includes(order.status));
  const outstandingOrders = activeOrders.filter((order) => order.balance_cents > 0);
  const attentionQuotes = quotes.filter((quote) => quoteNeedsAttention(quote.status, quote.valid_until, soonThrough));
  const attentionShipments = shipments.filter((shipment) => shipmentNeedsAttention(shipment, now.getTime()));
  const badges: CeoBadgeCounts = {
    Approvals: approvals.length,
    Enquiries: Object.values(enquiryBadges).reduce((sum, count) => sum + count, 0) + vehicleRequests.length,
    "General Enquiries": enquiryBadges.general,
    "Vehicle Enquiries": enquiryBadges.vehicle,
    "Vehicle Sourcing Requests": enquiryBadges.sourcing + vehicleRequests.length,
    "Quote Requests": enquiryBadges.quote,
    Orders: activeOrders.length,
    Payments: outstandingOrders.length,
    Quotations: attentionQuotes.length,
    Shipments: attentionShipments.length,
  };

  const sources: DashboardNotification[] = [
    ...approvals.map((row) => ({
      sourceType: "approval" as const,
      sourceId: row.id,
      title: "Approval pending",
      description: row.summary,
      occurredAt: row.requested_at,
      href: routes.ceo.approvals,
      unread: true,
    })),
    ...pendingEnquiries.map((row) => {
      const category = enquiryAttentionCategory(row);
      const label = category === "quote" ? "quote request" : category === "vehicle" ? "vehicle enquiry" : category === "sourcing" ? "sourcing request" : "general enquiry";
      return {
        sourceType: "enquiry" as const,
        sourceId: row.id,
        title: `Unanswered ${label}`,
        description: `${row.reference} · ${row.subject || label}`,
        occurredAt: row.created_at,
        href: routes.ceo.enquiry(row.id),
        unread: true,
      };
    }),
    ...vehicleRequests.map((row) => ({
      sourceType: "vehicle_request" as const,
      sourceId: row.id,
      title: "New vehicle sourcing request",
      description: `${row.reference} · ${row.make} ${row.model} · ${row.name}`,
      occurredAt: row.created_at,
      href: `${routes.ceo.inbox}?category=vehicle_requests`,
      unread: true,
    })),
    ...attentionQuotes.map((row) => ({
      sourceType: "quote" as const,
      sourceId: row.id,
      title: row.status === "expired" || (row.status === "sent" && row.valid_until < today) ? "Quotation expired" : "Quotation requires attention",
      description: `${row.number ?? "Draft quotation"} · ${QUOTE_STATUS_LABEL[row.status]}`,
      occurredAt: row.updated_at,
      href: routes.ceo.quote(row.id),
      unread: true,
    })),
    ...outstandingOrders.map((row) => ({
      sourceType: "order" as const,
      sourceId: row.id,
      title: "Outstanding order balance",
      description: `${row.reference ?? "Order"} · ${formatMoney({ cents: row.balance_cents, currency: "USD" })} due · ${ORDER_STATUS_LABEL[row.status]}`,
      occurredAt: row.updated_at,
      href: routes.ceo.order(row.id),
      unread: true,
    })),
    ...attentionShipments.map((row) => ({
      sourceType: "shipment" as const,
      sourceId: row.id,
      title: "Shipment requires attention",
      description: `${row.reference} · ${shipmentDescription(row, now)}`,
      occurredAt: row.last_activity_at,
      href: routes.ceo.shipment(row.id),
      unread: true,
    })),
  ];

  const readRows = sources.length
    ? await collectRows(
        (from, to) => supabase.from("staff_notification_reads").select("source_type,source_id")
          .eq("staff_id", staff.id).order("read_at", { ascending: true }).order("source_type").order("source_id").range(from, to),
        "notification read states",
      )
    : [];
  const readKeys = new Set(readRows.map((row) => dashboardNotificationKey(row.source_type, row.source_id)));
  const notifications = sources
    .map((source) => ({
      ...source,
      unread: !readKeys.has(dashboardNotificationKey(source.sourceType, source.sourceId)),
    }))
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const notificationCount = notifications.filter((notification) => notification.unread).length;

  return (
    <CeoPortalFrame
      key={`${staff.id}-${active}`}
      title={title}
      description={description}
      largeTitle={largeTitle}
      active={active}
      nav={ceoNav(staff.role, badges)}
      role={staff.role}
      name={staff.name}
      email={staff.email}
      dateLabel={new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(new Date())}
      notificationCount={notificationCount}
      notifications={notifications.slice(0, 5)}
      actions={actions}
      quotationDashboard={quotationDashboard}
    >
      {children}
    </CeoPortalFrame>
  );
}
