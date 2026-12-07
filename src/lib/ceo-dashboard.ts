import { deadlineFlag, isStale } from "@/lib/shipments";
import { enquiryCategory } from "@/lib/enquiries";
import type { Enquiry, EnquiryStatus, OrderStatus, QuoteStatus, Shipment, VehicleStatus } from "@/lib/db/types";

export type DashboardPeriod = "7d" | "30d" | "90d" | "1y";

export type ActivityBucket = {
  start: string;
  end: string;
  label: string;
  axisLabel: string;
};

export type ActivityPoint = ActivityBucket & {
  enquiries: number;
  sourcing: number;
  quoteRequests: number;
  quotations: number;
  orders: number;
};

export const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  "awaiting_deposit",
  "deposit_received",
  "paid_in_full",
  "preparing_documents",
  "export_in_progress",
  "shipped",
  "arrived",
];

const RESOLVED_ENQUIRY_STATUSES: EnquiryStatus[] = ["won", "lost", "spam"];

type EnquiryCategoryFields = Pick<Enquiry, "kind" | "subject" | "source_path" | "vehicle_id">;

export type PendingEnquiryRow = EnquiryCategoryFields & {
  status: EnquiryStatus;
  first_response_at: string | null;
};

export function isUnansweredEnquiry(enquiry: Pick<PendingEnquiryRow, "status" | "first_response_at">) {
  return enquiry.first_response_at === null && !RESOLVED_ENQUIRY_STATUSES.includes(enquiry.status);
}

export const enquiryAttentionCategory = enquiryCategory;

export function pendingEnquiryCounts(enquiries: PendingEnquiryRow[]) {
  const counts = { general: 0, vehicle: 0, sourcing: 0, quote: 0 };
  for (const enquiry of enquiries) {
    if (isUnansweredEnquiry(enquiry)) counts[enquiryAttentionCategory(enquiry)] += 1;
  }
  return counts;
}

export function isActiveOrder(status: OrderStatus) {
  return ACTIVE_ORDER_STATUSES.includes(status);
}

export function isInventoryVehicle(status: VehicleStatus) {
  return status !== "sold" && status !== "withdrawn";
}

export function quoteNeedsAttention(status: QuoteStatus, validUntil: string, soonThrough: string) {
  return status === "draft" || status === "previewed" || status === "expired" ||
    (status === "sent" && validUntil <= soonThrough);
}

export function shipmentNeedsAttention(
  shipment: Pick<Shipment, "stage" | "delayed" | "last_activity_at" | "vessel_cutoff_at">,
  nowMs: number,
) {
  if (shipment.stage === "released") return false;
  return (shipment.delayed && shipment.stage !== "arrived") || isStale(shipment.last_activity_at, shipment.stage, nowMs) ||
    ["soon", "missed"].includes(deadlineFlag(shipment.vessel_cutoff_at, shipment.stage, nowMs));
}

export function dashboardPeriod(value: string | undefined): DashboardPeriod {
  return value === "30d" || value === "90d" || value === "1y" ? value : "7d";
}

function dayStart(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function formatDay(value: number, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(value);
}

export function createActivityBuckets(period: DashboardPeriod, now = new Date()): ActivityBucket[] {
  const today = dayStart(now);
  if (period === "1y") {
    const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    return Array.from({ length: 12 }, (_, index) => {
      const start = Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + index, 1);
      const end = Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + index + 1, 1);
      return {
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        label: formatDay(start, { month: "long", year: "numeric" }),
        axisLabel: formatDay(start, { month: "short" }),
      };
    });
  }

  if (period === "90d") {
    const firstDay = today - 89 * 24 * 60 * 60 * 1000;
    return Array.from({ length: 13 }, (_, index) => {
      const start = firstDay + index * 7 * 24 * 60 * 60 * 1000;
      const end = Math.min(start + 7 * 24 * 60 * 60 * 1000, today + 24 * 60 * 60 * 1000);
      return {
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        label: `${formatDay(start, { month: "short", day: "numeric" })} - ${formatDay(end - 1, { month: "short", day: "numeric" })}`,
        axisLabel: formatDay(start, { month: "short", day: "numeric" }),
      };
    });
  }

  const dayCount = period === "30d" ? 30 : 7;
  const firstDay = today - (dayCount - 1) * 24 * 60 * 60 * 1000;
  return Array.from({ length: dayCount }, (_, index) => {
    const start = firstDay + index * 24 * 60 * 60 * 1000;
    const end = start + 24 * 60 * 60 * 1000;
    const axisLabel = period === "7d"
      ? formatDay(start, { weekday: "short", day: "numeric" })
      : formatDay(start, { month: "short", day: "numeric" });
    return {
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      label: formatDay(start, { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
      axisLabel,
    };
  });
}

export type DatedEnquiry = EnquiryCategoryFields & { created_at: string };
export type DatedRecord = { created_at: string };

export function buildActivityPoints(
  buckets: ActivityBucket[],
  enquiries: DatedEnquiry[],
  quotations: DatedRecord[],
  orders: DatedRecord[],
): ActivityPoint[] {
  const points = buckets.map((bucket) => ({ ...bucket, enquiries: 0, sourcing: 0, quoteRequests: 0, quotations: 0, orders: 0 }));
  const bucketIndex = (createdAt: string) => {
    const time = Date.parse(createdAt);
    return points.findIndex((point) => time >= Date.parse(point.start) && time < Date.parse(point.end));
  };

  for (const enquiry of enquiries) {
    const index = bucketIndex(enquiry.created_at);
    if (index < 0) continue;
    points[index].enquiries += 1;
    if (enquiryCategory(enquiry) === "sourcing") points[index].sourcing += 1;
    if (enquiry.kind === "quote_request") points[index].quoteRequests += 1;
  }
  for (const quotation of quotations) {
    const index = bucketIndex(quotation.created_at);
    if (index >= 0) points[index].quotations += 1;
  }
  for (const order of orders) {
    const index = bucketIndex(order.created_at);
    if (index >= 0) points[index].orders += 1;
  }

  return points;
}

export function enquiryCategoryCounts(enquiries: DatedEnquiry[]) {
  return enquiries.reduce(
    (counts, enquiry) => {
      counts[enquiryCategory(enquiry)] += 1;
      return counts;
    },
    { general: 0, vehicle: 0, sourcing: 0, quote: 0 },
  );
}
