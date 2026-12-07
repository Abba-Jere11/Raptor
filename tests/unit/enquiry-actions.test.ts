import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), after: vi.fn(), send: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/env", () => ({ env: { siteUrl: "https://example.test" }, serviceRoleKey: () => "local-test-key" }));
vi.mock("@/lib/email/send", () => ({ sendTemplateEmail: mocks.send }));
vi.mock("@/lib/media/cover", () => ({ loadVehicleEmailImages: async () => ({ primary: null, additional: [] }) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: mocks.rpc,
    from: (table: string) => ({
      select: (columns: string) => {
        if (table === "staff_users") {
          return { eq: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [{ id: "ceo", email: "staff@example.test" }] }) }) }) }) };
        }
        return {
          eq: () => ({
            maybeSingle: async () => ({
              data: table === "enquiries"
                ? columns === "id, reference" ? { id: "enquiry-id", reference: "ENQ-1" } : { assigned_to: null, subject: "Question" }
                : { year: 2020, make: "Make", model: "Model", trim: null, slug: "car", stock_number: "RA-1", price_cents: 100, currency: "USD", status: "available" },
              error: null,
            }),
          }),
        };
      },
    }),
  }),
}));

import { submitEnquiry } from "@/lib/enquiry-actions";

const vehicle = "11111111-1111-4111-8111-111111111111";

function form(kind: string, subject: string, source: string) {
  const data = new FormData();
  data.set("form_started", String(Date.now() - 3000));
  data.set("kind", kind);
  data.set("name", "Example Person");
  data.set("email", "person@example.test");
  data.set("subject", subject);
  data.set("message", "  Original message\n");
  data.set("source_path", source);
  return data;
}

describe("public enquiry actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rpc.mockResolvedValue({ data: [{ enquiry_id: "enquiry-id", reference: "ENQ-1" }], error: null });
    mocks.send.mockResolvedValue(undefined);
  });

  it("keeps the five enquiry experiences distinct and preserves vehicle context", async () => {
    const general = form("enquiry", "General enquiry", "/#enquiry");
    const contact = form("enquiry", "Vehicle sourcing request", "/contact");
    const information = form("information", "", "/inventory/car");
    information.set("vehicle_id", vehicle);
    const quotation = form("quote_request", "", "/inventory/car");
    quotation.set("vehicle_id", vehicle);
    quotation.set("destination_other", "Tema, Ghana");
    const sourcing = form("enquiry", "Vehicle sourcing request", "/#enquiry");
    sourcing.set("sourcing_request", "1");
    sourcing.set("sourcing_budget_max", "15000.25");
    sourcing.set("sourcing_budget_currency", "usd");

    for (const data of [general, contact, information, quotation, sourcing]) {
      expect(await submitEnquiry({}, data)).toMatchObject({ done: true, reference: "ENQ-1" });
    }
    expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual([
      "submit_enquiry", "submit_enquiry", "submit_enquiry", "submit_enquiry", "submit_sourcing_enquiry",
    ]);
    expect(mocks.rpc.mock.calls[0][1]).toMatchObject({ p_kind: "enquiry", p_vehicle_id: null, p_message: "  Original message\n" });
    expect(mocks.rpc.mock.calls[1][1]).toMatchObject({ p_kind: "enquiry", p_source_path: "/contact" });
    expect(mocks.rpc.mock.calls[2][1]).toMatchObject({ p_kind: "information", p_vehicle_id: vehicle });
    expect(mocks.rpc.mock.calls[3][1]).toMatchObject({ p_kind: "quote_request", p_vehicle_id: vehicle, p_destination_other: "Tema, Ghana" });
    expect(mocks.rpc.mock.calls[4][1].p_details).toMatchObject({ budget_max: "15000.25", budget_currency: "USD" });
  });

  it("schedules customer and staff acknowledgements after a saved enquiry", async () => {
    expect(await submitEnquiry({}, form("enquiry", "General enquiry", "/#enquiry"))).toHaveProperty("done", true);
    expect(mocks.after).toHaveBeenCalledOnce();
    await mocks.after.mock.calls[0][0]();
    expect(mocks.send).toHaveBeenCalledTimes(2);
    expect(mocks.send.mock.calls.map(([input]) => input.key)).toEqual(["enquiry_received", "staff_new_enquiry"]);
  });
});
