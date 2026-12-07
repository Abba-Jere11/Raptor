import { describe, expect, it } from "vitest";
import { parseVehicleCost, parseVehicleNumbers } from "@/lib/vehicle-input";

function vehicleForm() {
  const form = new FormData();
  form.set("vin", "zff67nfa2d0123456");
  form.set("year", "2020");
  form.set("mileage", "0");
  form.set("price", "120.50");
  form.set("title_status", "clean");
  return form;
}

describe("vehicle inputs", () => {
  it("parses an optional VIN and exact USD cents", () => {
    const form = vehicleForm();
    expect(parseVehicleNumbers(form)).toEqual({ vin: "ZFF67NFA2D0123456", year: 2020, mileage: 0, price_cents: 12050, title_status: "clean" });
    form.set("vin", "");
    expect(parseVehicleNumbers(form)).toMatchObject({ vin: null });
  });

  it("rejects invalid numbers and title values rather than rounding or defaulting", () => {
    for (const [field, value] of [
      ["vin", "INVALID"],
      ["year", "1899"],
      ["mileage", ""],
      ["mileage", "1.5"],
      ["mileage", "2147483648"],
      ["price", ""],
      ["price", "1.234"],
      ["price", "999999999999999999"],
      ["title_status", "new"],
    ]) {
      const form = vehicleForm();
      form.set(field, value);
      expect(parseVehicleNumbers(form)).toHaveProperty("error");
    }
  });

  it("validates cost kinds and amounts without rounding", () => {
    const form = new FormData();
    form.set("kind", "repair");
    form.set("amount", "0.29");
    expect(parseVehicleCost(form)).toEqual({ kind: "repair", amount_cents: 29 });
    form.set("amount", "12.345");
    expect(parseVehicleCost(form)).toHaveProperty("error");
    form.set("amount", "10");
    form.set("kind", "invalid");
    expect(parseVehicleCost(form)).toHaveProperty("error");
  });
});
