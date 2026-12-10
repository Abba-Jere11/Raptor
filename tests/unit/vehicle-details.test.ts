import { describe, expect, it } from "vitest";
import { colourSwatch, groupVehicleFeatures, vehicleDisplayTitle, vehiclePhotoAlt, vehicleStats, vehicleSubtitle } from "@/lib/vehicle-details";

describe("vehicle detail presentation helpers", () => {
  it("cleans redundant make prefixes and keeps meaningful trim as a subtitle", () => {
    const vehicle = { year: 2026, make: "Mercedes-Benz", model: "Mercedes-Benz SL 680", trim: "Monogram Series" };
    expect(vehicleDisplayTitle(vehicle)).toBe("2026 Mercedes-Benz SL 680");
    expect(vehicleSubtitle(vehicle)).toBe("Monogram Series");
    expect(vehicleSubtitle({ ...vehicle, trim: "SL 680" })).toBe("");
    expect(vehicleDisplayTitle({ ...vehicle, model: "2026 Mercedes-Benz Mercedes-Maybach SL 680" })).toBe(
      "2026 Mercedes-Benz Mercedes-Maybach SL 680",
    );
    expect(vehicleSubtitle({ ...vehicle, trim: "2026 Monogram Series" })).toBe("Monogram Series");
  });

  it("does not turn a raw photo filename into customer-facing alternative text", () => {
    expect(vehiclePhotoAlt("2026 Mercedes-Benz SL 680", "IMG_2048.JPG", 0, null)).toBe(
      "2026 Mercedes-Benz SL 680, vehicle photograph 1",
    );
    expect(vehiclePhotoAlt("2026 Mercedes-Benz SL 680", "cover-3", 1, null)).toBe(
      "2026 Mercedes-Benz SL 680, vehicle photograph 2",
    );
    expect(vehiclePhotoAlt("2026 Mercedes-Benz SL 680", "2026 Mercedes-Benz SL 680 — front three-quarter view", 2, null)).toBe(
      "2026 Mercedes-Benz SL 680, front three-quarter view",
    );
    expect(vehiclePhotoAlt("2026 Mercedes-Benz SL 680", "Front exterior view", 1, "paint chip")).toBe(
      "2026 Mercedes-Benz SL 680, Front exterior view, noted flaw: paint chip",
    );
  });

  it("extracts only populated statistics from the vehicle record", () => {
    expect(
      vehicleStats({
        year: 2024,
        mileage: 1250,
        mileage_unit: "mi",
        engine: "V12",
        power: "",
        horsepower: null,
        horsepower_unit: "hp",
        transmission: "Automatic",
        drivetrain: null,
      }),
    ).toEqual([
      { key: "mileage", label: "Mileage", value: "1,250 mi" },
      { key: "engine", label: "Engine", value: "V12" },
      { key: "transmission", label: "Transmission", value: "Automatic" },
      { key: "year", label: "Year", value: "2024" },
    ]);
  });

  it("uses structured horsepower and the selected mileage unit without changing legacy power", () => {
    expect(vehicleStats({
      year: 2024,
      mileage: 1250,
      mileage_unit: "km",
      engine: null,
      power: "Combined legacy power",
      horsepower: 657,
      horsepower_unit: "hp",
      transmission: null,
      drivetrain: null,
    })).toEqual([
      { key: "mileage", label: "Mileage", value: "1,250 km" },
      { key: "power", label: "Power", value: "657 hp" },
      { key: "year", label: "Year", value: "2024" },
    ]);
  });

  it("groups every distinct recorded feature without inventing features", () => {
    expect(groupVehicleFeatures(["V12 engine", "Heated seats", "V12 engine", "Carbon-fiber trim"])).toEqual([
      { label: "Performance & engineering", features: ["V12 engine"] },
      { label: "Comfort & technology", features: ["Heated seats"] },
      { label: "Exterior", features: ["Carbon-fiber trim"] },
    ]);
  });

  it("uses a neutral swatch for unrecognized colours", () => {
    expect(colourSwatch("Obsidian Black Metallic")).toBe("#24272b");
    expect(colourSwatch("Unlisted finish")).toBe("#e9eaec");
  });
});
