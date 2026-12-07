import { describe, expect, it } from "vitest";
import { filterMailEnquiries, type MailEnquiry } from "@/lib/mail-enquiries";

const row: MailEnquiry = {
  enquiry: {
    id: "enquiry-1", reference: "ENQ-123", kind: "enquiry", customer_id: "customer-1",
    vehicle_id: null, vehicle_snapshot: null, vehicle_stock_snapshot: null, destination_id: null,
    destination_other: null, message: "Please help", subject: "Vehicle sourcing request",
    preferred_contact: "email", status: "new", assigned_to: null, first_response_at: null,
    source_path: "/#enquiry", created_at: "2026-01-01", updated_at: "2026-01-01",
  },
  customer: {
    id: "customer-1", name: "Alex Example", email: "alex@example.test", whatsapp: null,
    country: null, preferred_contact: "email", created_at: "2026-01-01", updated_at: "2026-01-01",
  },
  vehicle: null,
  sourcing: {
    make: "Example Motors", model: "Roadster", make_reference_id: null, model_reference_id: null,
    variant: null, year_preference: null, budget: null, budget_max: null, budget_currency: null,
    condition: null, body_style: null, mileage: null, color: null, destination: null,
    destination_country: null, destination_port: null, destination_country_id: null,
    destination_port_id: null, timeframe: null,
  },
};

describe("mail enquiry filters", () => {
  it("uses the existing category and searches customer, reference and sourcing requirements", () => {
    expect(filterMailEnquiries([row], "sourcing", "roadster")).toEqual([row]);
    expect(filterMailEnquiries([row], "all", "ENQ-123")).toEqual([row]);
    expect(filterMailEnquiries([row], "all", "ALEX@example.test")).toEqual([row]);
    expect(filterMailEnquiries([row], "vehicle", "")).toEqual([]);
    expect(filterMailEnquiries([row], "other", "")).toEqual([]);
  });
});
