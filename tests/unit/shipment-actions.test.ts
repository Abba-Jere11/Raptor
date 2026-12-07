import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireStaff: async () => ({ staff: { id: "staff", role: "ceo" } }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { addShipmentUpdate, updateShipment } from "@/lib/shipment-actions";
import { fromDatetimeLocal } from "@/lib/shipments";

describe("shipment input validation", () => {
  it("rejects impossible dates rather than normalizing or replacing them", () => {
    expect(fromDatetimeLocal("2024-02-29T12:30")).not.toBeNull();
    expect(fromDatetimeLocal("2025-02-29T12:30")).toBeNull();
    expect(fromDatetimeLocal("2026-04-31T12:30")).toBeNull();
    expect(fromDatetimeLocal("2026-01-01T25:30")).toBeNull();
  });

  it("requires a descriptive reason for a reported delay", async () => {
    const form = new FormData();
    form.set("stage", "at_port");
    form.set("delayed", "on");
    expect(await updateShipment("id", {}, form)).toHaveProperty("error", "Enter a delay reason.");
    form.set("note", "Operational update");
    expect(await addShipmentUpdate("id", {}, form)).toHaveProperty("error", "Enter a delay reason.");
  });

  it("does not replace an invalid update time with the current time", async () => {
    const form = new FormData();
    form.set("note", "Operational update");
    form.set("occurred_at", "2026-02-30T12:30");
    expect(await addShipmentUpdate("id", {}, form)).toHaveProperty("error", "Enter a valid update date and time.");
  });
});
