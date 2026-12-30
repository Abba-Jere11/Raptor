import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  single: vi.fn(),
  requireStaff: vi.fn(),
  references: vi.fn(),
  rpc: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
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
    mocks.redirect.mockImplementation(() => { throw new Error("redirected"); });
    mocks.requireStaff.mockResolvedValue({ staff: { id: "staff-id", role: "administrator" } });
    mocks.references.mockResolvedValue([
      { id: "make-id", category: "make", name: "Make", parent_id: null, active: true },
      { id: "model-id", category: "model", name: "Model", parent_id: "make-id", active: true },
      { id: "body-others", category: "body", name: "Others", parent_id: null, active: true },
      { id: "condition-new", category: "condition", name: "New", parent_id: null, active: true },
      { id: "condition-used", category: "condition", name: "Pre-owned", parent_id: null, active: true },
    ]);
  });

  it("submits an approved vehicle with exact cents and rejects an invalid price", async () => {
    const form = vehicleForm();
    form.set("make_id", "make-id");
    form.set("model_id", "model-id");
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });
    await expect(createVehicle({}, form)).rejects.toThrow("redirected");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      make: "Make", model: "Model", make_reference_id: "make-id", model_reference_id: "model-id",
      price_cents: 12345, mileage: 100, vin: null, status: "available",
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

  it("saves an incomplete vehicle as a private draft without requiring identity or price", async () => {
    const form = new FormData();
    form.set("listing_action", "draft");
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });

    await expect(createVehicle({}, form)).rejects.toThrow("redirected");

    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      year: null,
      make: null,
      model: null,
      price_cents: 0,
      status: "draft",
    }));
  });

  it("saves a CEO vehicle once as a draft before redirecting to its edit page", async () => {
    mocks.requireStaff.mockResolvedValue({ staff: { id: "ceo-id", role: "ceo" } });
    const form = vehicleForm();
    form.set("listing_action", "continue_to_photos");
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });

    await expect(createVehicle({}, form)).rejects.toThrow("redirected");

    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ status: "draft" }));
    expect(mocks.redirect).toHaveBeenCalledWith("/ceo/vehicles/vehicle-id/media");
  });

  it("does not publish an incomplete vehicle", async () => {
    const form = new FormData();
    form.set("listing_action", "publish");

    await expect(createVehicle({}, form)).resolves.toEqual({
      error: "Year, make, model, and vehicle price are required to publish a listing.",
    });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("returns reference-loading failures as a visible action error", async () => {
    const form = vehicleForm();
    mocks.references.mockRejectedValue(new Error("Could not load approved reference values: fetch failed"));

    await expect(createVehicle({}, form)).resolves.toEqual({
      error: "Could not load approved reference values: fetch failed",
    });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("returns reference-loading failures from an existing vehicle save as an action error", async () => {
    mocks.requireStaff.mockResolvedValue({ staff: { id: "ceo-id", role: "ceo" } });
    mocks.single.mockResolvedValue({
      data: { make: "Make", model: "Model", body: null, fuel: null, transmission: null, drivetrain: null },
      error: null,
    });
    mocks.references.mockRejectedValue(new Error("Could not load approved reference values: fetch failed"));

    await expect(updateVehicle("vehicle-id", "draft", {}, vehicleForm())).resolves.toEqual({
      error: "Could not load approved reference values: fetch failed",
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("stores horsepower, torque, units and editable specification rows", async () => {
    const form = vehicleForm();
    form.set("horsepower", "657");
    form.set("horsepower_unit", "hp");
    form.set("torque", "627");
    form.set("torque_unit", "lb-ft");
    form.set("vehicle_condition", "pre_owned");
    form.set("mileage_unit", "km");
    form.set("specifications", JSON.stringify([{ name: "Braking System", value: "Carbon-Ceramic Brakes" }]));
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });

    await expect(createVehicle({}, form)).rejects.toThrow("redirected");

    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      power: "657 hp",
      horsepower: 657,
      torque: 627,
      torque_unit: "lb-ft",
      vehicle_condition: "pre_owned",
      mileage_unit: "km",
      specifications: [{ name: "Braking System", value: "Carbon-Ceramic Brakes" }],
    }));
  });

  it("saves Others descriptions per vehicle and requires the description", async () => {
    const form = vehicleForm();
    form.set("body", "Others");
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });

    expect(await createVehicle({}, form)).toEqual({ error: "Enter a description when Others is selected." });
    expect(mocks.insert).not.toHaveBeenCalled();

    form.set("body_description", "Three-wheeler");
    await expect(createVehicle({}, form)).rejects.toThrow("redirected");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      body: "Others",
      body_description: "Three-wheeler",
    }));
  });

  it("stores a canonical body type when a database alias is selected", async () => {
    mocks.references.mockResolvedValue([
      { id: "make-id", category: "make", name: "Make", parent_id: null, active: true },
      { id: "model-id", category: "model", name: "Model", parent_id: "make-id", active: true },
      { id: "body-sedan", category: "body", name: "Sedan", aliases: ["Saloon"], parent_id: null, active: true },
    ]);
    const form = vehicleForm();
    form.set("body", "Saloon");
    mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "vehicle-id" }, error: null }) }) });

    await expect(createVehicle({}, form)).rejects.toThrow("redirected");
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ body: "Sedan" }));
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

  it("lets the CEO save live listing description and price without an approval request", async () => {
    mocks.requireStaff.mockResolvedValue({ staff: { id: "ceo-id", role: "ceo" } });
    mocks.single.mockResolvedValue({
      data: {
        vin: null, year: 2020, make: "Make", model: "Model", make_manual: false, model_manual: false,
        make_reference_id: "make-id", model_reference_id: "model-id", price_cents: 12345,
        description: "Old description", features: ["Old feature"],
        body: null, fuel: null, transmission: null, drivetrain: null,
      },
      error: null,
    });
    mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
    const form = vehicleForm();
    form.set("description", "Updated description");
    form.set("features", "Updated feature");
    form.set("price", "200");
    expect(await updateVehicle("vehicle-id", "available", {}, form)).toEqual({ ok: "Saved." });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      description: "<p>Updated description</p>",
      features: ["Updated feature"],
      price_cents: 20000,
    }));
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

  it("retains saved fields on Continue to Photos when an incomplete form omits them", async () => {
    mocks.requireStaff.mockResolvedValue({ staff: { id: "ceo-id", role: "ceo" } });
    mocks.references.mockResolvedValue([]);
    mocks.single.mockResolvedValue({
      data: {
        vin: "1HGCM82633A004352",
        year: 2020,
        make: "Legacy make",
        model: "Legacy model",
        make_manual: true,
        model_manual: true,
        make_reference_id: null,
        model_reference_id: null,
        trim: "Touring",
        body: "Old Body",
        body_description: null,
        fuel: "Hybrid",
        transmission: "Automatic",
        drivetrain: "All-wheel drive",
        engine: "V6",
        power: "300 hp",
        horsepower: 300,
        horsepower_unit: "hp",
        torque: 250,
        torque_unit: "lb-ft",
        vehicle_condition: "pre_owned",
        mileage: 100,
        mileage_unit: "mi",
        title_status: "clean",
        location: "Seattle",
        price_cents: 1234500,
        description: "Saved description",
        features: ["Heated seats"],
        specifications: [{ name: "Brakes", value: "Disc" }],
        exterior: "Blue",
        interior: "Black",
        export_ready: true,
      },
      error: null,
    });
    mocks.update.mockReturnValue({ eq: async () => ({ error: null }) });
    const form = new FormData();
    form.set("listing_action", "continue_to_photos");

    await expect(updateVehicle("vehicle-id", "available", {}, form)).rejects.toThrow("redirected");

    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      vin: "1HGCM82633A004352",
      year: 2020,
      make: "Legacy make",
      model: "Legacy model",
      trim: "Touring",
      body: "Old Body",
      fuel: "Hybrid",
      transmission: "Automatic",
      drivetrain: "All-wheel drive",
      price_cents: 1234500,
      description: "<p>Saved description</p>",
      features: ["Heated seats"],
      specifications: [{ name: "Brakes", value: "Disc" }],
      export_ready: true,
    }));
    expect(mocks.redirect).toHaveBeenCalledWith("/ceo/vehicles/vehicle-id/media");
  });
});
