import { describe, expect, it } from "vitest";
import { TEST } from "../helpers/fixtures";
import { anonClient, signInAal2 } from "../helpers/supabase";

const stamp = () => Date.now().toString(36);
const uniqueVin = () => `ZFF67NFA2F${String(Math.floor(1000000 + Math.random() * 8999999))}`;

async function staffVehicle() {
  const admin = await signInAal2(TEST.admin.email, TEST.admin.password, TEST.admin.totp);
  const created = await admin
    .from("vehicles")
    .insert({
      vin: uniqueVin(),
      year: 2020,
      make: "ShipMake",
      model: "ShipModel",
      price_cents: 50_000_00,
      mileage: 1000,
      location: "Miami, FL",
      title_status: "clean",
      is_mock: true,
    })
    .select("id")
    .single();
  expect(created.error).toBeNull();
  return { admin, vehicleId: created.data!.id as string };
}

describe("destinations rates and shipments", () => {
  it("public view omits rates unless the port is Open and the dates are current", async () => {
    const ceo = await signInAal2(TEST.ceo.email, TEST.ceo.password, TEST.ceo.totp);
    const port = `RatePort-${stamp()}`;
    const destination = await ceo
      .from("destinations")
      .insert({ country: "Ghana", port, status: "confirm_each_time", notes: "MOCK DATA" })
      .select("id")
      .single();
    expect(destination.error).toBeNull();
    const id = destination.data!.id;
    const rate = await ceo.from("destination_rates").insert({
      destination_id: id,
      method: "Container",
      low_cents: 2_900_00,
      high_cents: 3_600_00,
      valid_from: "2020-01-01",
      valid_until: "2099-01-01",
    });
    expect(rate.error).toBeNull();
    const anon = anonClient();
    const hidden = await anon.from("public_destination_rates").select("id").eq("destination_id", id);
    expect(hidden.data ?? []).toEqual([]);
    expect((await ceo.from("destinations").update({ status: "open" }).eq("id", id)).error).toBeNull();
    const shown = await anon.from("public_destination_rates").select("low_cents, high_cents, method").eq("destination_id", id);
    expect(shown.error).toBeNull();
    expect(shown.data).toEqual([{ low_cents: 2_900_00, high_cents: 3_600_00, method: "Container" }]);
    expect((await ceo.from("destination_rates").update({ valid_until: "2020-02-01" }).eq("destination_id", id)).error).toBeNull();
    const expired = await anon.from("public_destination_rates").select("id").eq("destination_id", id);
    expect(expired.data ?? []).toEqual([]);
  });

  it("calculates the 72-hour deadline from the vessel cut-off and flags stale files", async () => {
    const { admin, vehicleId } = await staffVehicle();
    const created = await admin.from("shipments").insert({ vehicle_id: vehicleId }).select("id, reference").single();
    expect(created.error).toBeNull();
    const cutoff = "2026-11-06T14:00:00.000Z";
    const updated = await admin
      .from("shipments")
      .update({ vessel_cutoff_at: cutoff })
      .eq("id", created.data!.id)
      .select("deadline_72h_at")
      .single();
    expect(updated.error).toBeNull();
    expect(Date.parse(updated.data?.deadline_72h_at ?? "")).toBe(Date.parse("2026-11-03T14:00:00.000Z"));
    const board = await admin.from("shipment_board").select("deadline_flag, checklist_done, checklist_total").eq("id", created.data!.id).single();
    expect(board.error).toBeNull();
    expect(board.data?.checklist_total).toBe(14);
    expect((board.data?.checklist_done ?? 0) >= 1).toBe(true);
    expect(["missed", "soon", "ok"]).toContain(board.data?.deadline_flag);

    const backdated = await admin
      .from("shipments")
      .update({ last_activity_at: "2020-01-01T00:00:00.000Z" })
      .eq("id", created.data!.id)
      .select("id");
    expect(backdated.error).toBeNull();
    const stale = await admin.from("shipment_board").select("stale").eq("id", created.data!.id).single();
    expect(stale.data?.stale).toBe(true);
  });

  it("blocks the Administrator from customers, notification_log inserts and public shipment tables", async () => {
    const admin = await signInAal2(TEST.admin.email, TEST.admin.password, TEST.admin.totp);
    const customers = await admin.from("customers").select("id");
    expect(customers.data ?? []).toEqual([]);
    expect(customers.error).toBeTruthy();
    const mail = await admin.from("notification_log").insert({
      template_key: "quotation_sent",
      audience: "customer",
      to_email: "buyer@example.com",
      subject: "Hello",
      status: "sent",
      provider: "none",
    });
    expect(mail.error).toBeTruthy();
    const anon = anonClient();
    const hidden = await anon.from("shipments").select("id");
    expect(hidden.data ?? []).toEqual([]);
    expect(hidden.error).toBeTruthy();
    const rates = await anon.from("destination_rates").select("id");
    expect(rates.data ?? []).toEqual([]);
  });

  it("lets Sales see the board but not write shipments or rates", async () => {
    const { admin, vehicleId } = await staffVehicle();
    const created = await admin.from("shipments").insert({ vehicle_id: vehicleId }).select("id").single();
    expect(created.error).toBeNull();
    const sales = await signInAal2(TEST.sales.email, TEST.sales.password, TEST.sales.totp);
    const seen = await sales.from("shipment_board").select("id").eq("id", created.data!.id).maybeSingle();
    expect(seen.error).toBeNull();
    expect(seen.data?.id).toBe(created.data!.id);
    const write = await sales.from("shipments").update({ notes: "no" }).eq("id", created.data!.id);
    expect(write.error).toBeTruthy();
    const rate = await sales.from("destination_rates").insert({
      destination_id: "00000000-0000-0000-0000-000000000000",
      method: "Container",
      low_cents: 1,
      high_cents: 2,
      valid_from: "2026-01-01",
    });
    expect(rate.error).toBeTruthy();
  });
});
