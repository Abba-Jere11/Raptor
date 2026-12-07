import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  single: vi.fn(),
  requireStaff: vi.fn(),
  references: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/lib/auth", () => ({ requireStaff: mocks.requireStaff }));
vi.mock("@/lib/reference-queries", () => ({ loadActiveReferences: mocks.references }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: mocks.rpc,
    from: () => ({
      insert: mocks.insert,
      update: mocks.update,
      select: () => ({ eq: () => ({ single: mocks.single }) }),
    }),
  }),
}));

import { addCost, createVehicle, updateVehicle } from "@/app/admin/actions";

function vehicleForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    year: "2020", make: "Make", model: "Model", mileage: "100", price: "123.45", title_status: "clean",
  })) form.set(key, value);
  return form;
}

describe("vehicle form actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireStaff.mockResolvedValue({ staff: { id: "staff-id", role: "administrator" } });
    mocks.references.mockResolvedValue([
      { id: "make-id", category: "make", name: "Make", parent_id: null, active: true },
      { id: "model-id", category: "model", name: "Model", parent_id: "make-id", active: true },
    ]);
  });

  it("submits an approved vehicle with exact cents and rejects an invalid price", async () => {
    const form = vehicleForm();
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });
    await expect(createVehicle({}, form)).rejects.toThrow("redirected");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      make: "Make", model: "Model", price_cents: 12345, mileage: 100, vin: null, status: "available",
    }));
    form.set("price", "1.234");
    expect(await createVehicle({}, form)).toHaveProperty("error");
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });

  it("does not save an invalid vehicle cost", async () => {
    const form = new FormData();
    form.set("kind", "repair");
    form.set("amount", "0.001");
    expect(await addCost("vehicle-id", {}, form)).toHaveProperty("error");
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("stores manual vehicle values without adding shared references", async () => {
    const form = vehicleForm();
    form.set("make", "Unlisted Make");
    form.set("model", "Unlisted Model");
    form.set("make_manual", "1");
    form.set("model_manual", "1");
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });
    await expect(createVehicle({}, form)).rejects.toThrow("redirected");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      make: "Unlisted Make", model: "Unlisted Model", make_manual: true, model_manual: true,
      make_reference_id: null, model_reference_id: null,
    }));
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });

  it("sends manual identity and metadata together for CEO approval", async () => {
    mocks.single.mockResolvedValue({
      data: { vin: null, year: 2020, make: "Make", model: "Model", make_manual: false, model_manual: false,
        make_reference_id: null, model_reference_id: null, price_cents: 12345, description: null, features: [],
        body: null, fuel: null, transmission: null, drivetrain: null },
      error: null,
    });
    mocks.rpc.mockResolvedValue({ error: null });
    mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
    const form = vehicleForm();
    form.set("make", "Unlisted Make");
    form.set("model", "Unlisted Model");
    form.set("make_manual", "1");
    form.set("model_manual", "1");
    expect(await updateVehicle("vehicle-id", "available", {}, form)).toHaveProperty("ok");
    expect(mocks.rpc).toHaveBeenCalledWith("propose_vehicle_change", expect.objectContaining({
      p_payload: expect.objectContaining({ make: "Unlisted Make", model: "Unlisted Model",
        make_manual: true, model_manual: true, make_reference_id: null, model_reference_id: null }),
    }));
    expect(mocks.update).not.toHaveBeenCalledWith(expect.objectContaining({ make: "Unlisted Make" }));
  });

  it("preserves unchanged legacy values while editing a vehicle", async () => {
    mocks.requireStaff.mockResolvedValue({ staff: { id: "ceo-id", role: "ceo" } });
    mocks.references.mockResolvedValue([]);
    mocks.single.mockResolvedValue({
      data: { make: " Legacy ", model: " Old Model ", body: " Old Body ", fuel: null, transmission: null, drivetrain: null },
      error: null,
    });
    mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
    const form = vehicleForm();
    form.set("make", " Legacy ");
    form.set("model", " Old Model ");
    form.set("body", " Old Body ");
    expect(await updateVehicle("vehicle-id", "available", {}, form)).toEqual({ ok: "Saved." });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ make: " Legacy ", model: " Old Model ", body: " Old Body " }));
  });
});
