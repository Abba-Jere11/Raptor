import { describe, expect, it } from "vitest";
import {
  buildActivityPoints,
  createActivityBuckets,
  dashboardPeriod,
  enquiryCategoryCounts,
  isActiveOrder,
  isInventoryVehicle,
  pendingEnquiryCounts,
  quoteNeedsAttention,
  shipmentNeedsAttention,
} from "@/lib/ceo-dashboard";
import { enquiryMatchesCategory, isEnquiryCategory } from "@/lib/enquiries";
import { ceoNav } from "@/lib/portals";

describe("CEO dashboard activity", () => {
  const now = new Date("2025-03-15T12:00:00.000Z");

  it("creates calendar buckets for each supported range", () => {
    expect(createActivityBuckets("7d", now)).toHaveLength(7);
    expect(createActivityBuckets("30d", now)).toHaveLength(30);
    expect(createActivityBuckets("90d", now)).toHaveLength(13);
    expect(createActivityBuckets("1y", now)).toHaveLength(12);
    expect(createActivityBuckets("7d", now)[6].start).toBe("2025-03-15T00:00:00.000Z");
  });

  it("defaults unknown chart periods to seven days", () => {
    expect(dashboardPeriod(undefined)).toBe("7d");
    expect(dashboardPeriod("invalid")).toBe("7d");
    expect(dashboardPeriod("1y")).toBe("1y");
  });

  it("counts real records once and labels enquiry subsets without adding them twice", () => {
    const buckets = createActivityBuckets("7d", now);
    const enquiries = [
      { created_at: "2025-03-15T08:00:00.000Z", kind: "enquiry", subject: "General question" },
      { created_at: "2025-03-15T09:00:00.000Z", kind: "enquiry", subject: "Vehicle sourcing request" },
      { created_at: "2025-03-14T09:00:00.000Z", kind: "information", subject: null },
      { created_at: "2025-03-13T09:00:00.000Z", kind: "quote_request", subject: null },
      { created_at: "2025-03-01T09:00:00.000Z", kind: "enquiry", subject: null },
    ].map((row) => ({ ...row, kind: row.kind as "enquiry" | "information" | "quote_request", source_path: null, vehicle_id: null }));
    const points = buildActivityPoints(
      buckets,
      enquiries,
      [{ created_at: "2025-03-15T10:00:00.000Z" }],
      [{ created_at: "2025-03-15T11:00:00.000Z" }],
    );
    const today = points[6];
    expect(today.enquiries).toBe(2);
    expect(today.sourcing).toBe(1);
    expect(today.quoteRequests).toBe(0);
    expect(today.quotations).toBe(1);
    expect(today.orders).toBe(1);
    expect(points.reduce((sum, point) => sum + point.enquiries, 0)).toBe(4);
    expect(enquiryCategoryCounts(enquiries)).toEqual({ general: 2, vehicle: 1, sourcing: 1, quote: 1 });
  });
});

describe("CEO dashboard attention rules", () => {
  it("counts only unanswered open enquiries once per category", () => {
    const enquiries = [
      { kind: "enquiry", subject: "General question", status: "new" as const, first_response_at: null },
      { kind: "information", subject: null, status: "contacted" as const, first_response_at: null },
      { kind: "enquiry", subject: "Vehicle sourcing request", status: "quoted" as const, first_response_at: null },
      { kind: "quote_request", subject: null, status: "new" as const, first_response_at: null },
      { kind: "enquiry", subject: "Already replied", status: "contacted" as const, first_response_at: "2025-03-14T10:00:00Z" },
      { kind: "enquiry", subject: "Resolved", status: "won" as const, first_response_at: null },
    ].map((row) => ({ ...row, kind: row.kind as "enquiry" | "information" | "quote_request", source_path: null, vehicle_id: null }));
    expect(pendingEnquiryCounts(enquiries)).toEqual({ general: 1, vehicle: 1, sourcing: 1, quote: 1 });
    expect(Object.values(pendingEnquiryCounts(enquiries)).reduce((sum, count) => sum + count, 0)).toBe(4);
  });

  it("uses the same categories for dashboard totals and unanswered badges", () => {
    const records = [
      { kind: "enquiry" as const, subject: "Vehicle sourcing request", source_path: "/contact", vehicle_id: null },
      { kind: "enquiry" as const, subject: "Existing inventory enquiry", source_path: "/#enquiry", vehicle_id: "vehicle" },
      { kind: "enquiry" as const, subject: "Vehicle sourcing request", source_path: "/#enquiry", vehicle_id: "vehicle" },
      { kind: "quote_request" as const, subject: null, source_path: "/inventory/car", vehicle_id: "vehicle" },
    ];
    expect(enquiryCategoryCounts(records.map((row) => ({ ...row, created_at: "2025-03-15T00:00:00Z" }))))
      .toEqual({ general: 1, vehicle: 1, sourcing: 1, quote: 1 });
    expect(pendingEnquiryCounts(records.map((row) => ({ ...row, status: "new" as const, first_response_at: null }))))
      .toEqual({ general: 1, vehicle: 1, sourcing: 1, quote: 1 });
  });

  it("excludes closed orders and sold or withdrawn vehicles from active totals", () => {
    expect(isActiveOrder("awaiting_deposit")).toBe(true);
    expect(isActiveOrder("arrived")).toBe(true);
    expect(isActiveOrder("closed")).toBe(false);
    expect(isActiveOrder("cancelled")).toBe(false);
    expect(isInventoryVehicle("available")).toBe(true);
    expect(isInventoryVehicle("reserved")).toBe(true);
    expect(isInventoryVehicle("sold")).toBe(false);
    expect(isInventoryVehicle("withdrawn")).toBe(false);
  });

  it("flags only quotations in progress or needing follow-up", () => {
    expect(quoteNeedsAttention("draft", "2025-04-15", "2025-03-15")).toBe(true);
    expect(quoteNeedsAttention("sent", "2025-03-18", "2025-03-22")).toBe(true);
    expect(quoteNeedsAttention("sent", "2025-04-15", "2025-03-22")).toBe(false);
    expect(quoteNeedsAttention("accepted", "2025-03-18", "2025-03-22")).toBe(false);
  });

  it("ignores released shipments while flagging operational delays and deadlines", () => {
    const now = Date.parse("2025-03-15T12:00:00Z");
    expect(shipmentNeedsAttention({
      stage: "at_sea",
      delayed: true,
      last_activity_at: "2025-03-15T10:00:00Z",
      vessel_cutoff_at: null,
    }, now)).toBe(true);
    expect(shipmentNeedsAttention({
      stage: "at_sea",
      delayed: false,
      last_activity_at: "2025-03-15T10:00:00Z",
      vessel_cutoff_at: "2025-03-19T00:00:00Z",
    }, now)).toBe(true);
    expect(shipmentNeedsAttention({
      stage: "released",
      delayed: true,
      last_activity_at: "2025-03-01T10:00:00Z",
      vessel_cutoff_at: "2025-03-10T00:00:00Z",
    }, now)).toBe(false);
  });
});

describe("enquiry category filters", () => {
  it("distinguishes general, vehicle, sourcing and quote-request records", () => {
    const base = { source_path: null, vehicle_id: null };
    expect(enquiryMatchesCategory({ ...base, kind: "enquiry", subject: "General question" }, "general")).toBe(true);
    expect(enquiryMatchesCategory({ ...base, kind: "information", subject: null }, "vehicle")).toBe(true);
    expect(enquiryMatchesCategory({ ...base, kind: "enquiry", subject: "Vehicle sourcing request" }, "sourcing")).toBe(true);
    expect(enquiryMatchesCategory({ ...base, kind: "quote_request", subject: null }, "quote")).toBe(true);
    expect(enquiryMatchesCategory({ ...base, kind: "enquiry", subject: "Vehicle sourcing request" }, "general")).toBe(false);
    expect(enquiryMatchesCategory({ ...base, kind: "enquiry", subject: "Vehicle sourcing request", source_path: "/contact" }, "general")).toBe(true);
    expect(enquiryMatchesCategory({ ...base, kind: "enquiry", subject: "Existing inventory enquiry", vehicle_id: "vehicle" }, "vehicle")).toBe(true);
    expect(enquiryMatchesCategory({ ...base, kind: "enquiry", subject: "Vehicle sourcing request", vehicle_id: "vehicle" }, "sourcing")).toBe(true);
    expect(isEnquiryCategory("vehicle")).toBe(true);
    expect(isEnquiryCategory("vehicle_request")).toBe(false);
  });

  it("uses the four enquiry categories under one parent without duplicate workflow links", () => {
    const nav = ceoNav("ceo");
    const enquiries = nav.find((item) => item.label === "Enquiries");
    expect(enquiries?.href).toBeUndefined();
    expect(enquiries?.children?.map((item) => item.label)).toEqual([
      "General Enquiries",
      "Vehicle Enquiries",
      "Vehicle Sourcing Requests",
      "Quote Requests",
    ]);
    expect(nav.some((item) => item.label === "Vehicle Requests" || item.label === "Quote Requests")).toBe(false);
    expect(nav.find((item) => item.label === "Quotations")?.href).toBe("/ceo/quotes");
  });

  it("attaches separate pending counts to the parent and its categories", () => {
    const nav = ceoNav("ceo", {
      Enquiries: 7,
      "General Enquiries": 2,
      "Vehicle Enquiries": 1,
      "Vehicle Sourcing Requests": 3,
      "Quote Requests": 1,
    });
    const enquiries = nav.find((item) => item.label === "Enquiries");
    expect(enquiries?.badge).toBe(7);
    expect(enquiries?.children?.map((item) => item.badge)).toEqual([2, 1, 3, 1]);
    expect(enquiries?.children?.map((item) => item.badgeLabel)).toEqual([
      "awaiting response",
      "awaiting response",
      "requests requiring attention",
      "awaiting response",
    ]);
  });
});
