import { describe, expect, it } from "vitest";
import type { FormReferenceCategory, FormReferenceValue } from "@/lib/db/types";
import {
  activeReferenceOptions,
  canonicalBodyTypeReferenceName,
  referenceMatches,
  validateDestinationReferences,
  validateVehicleReferences,
  vehicleConditionReferenceValue,
} from "@/lib/reference-data";

function value(id: string, category: FormReferenceCategory, parent_id: string | null, active = true): FormReferenceValue {
  return { id, category, parent_id, active, name: id, parent_category: null, source_key: null, aliases: [], source_metadata: {}, created_at: "", updated_at: "" };
}

describe("dependent reference options", () => {
  it("finds a canonical option by a case-insensitive alias", () => {
    const make = { ...value("auto-union", "make", null), name: "Auto Union", aliases: ["Auto-Union"] };
    expect(referenceMatches(make, "AUTO-UNION")).toBe(true);
    expect(referenceMatches(make, "Toyota")).toBe(false);
  });
  const values = [
    value("make-a", "make", null),
    value("make-b", "make", null),
    value("model-a", "model", "make-a"),
    value("model-b", "model", "make-b"),
    value("model-inactive", "model", "make-a", false),
    value("country-a", "country", null),
    value("country-b", "country", null, false),
    value("port-a", "port", "country-a"),
    value("port-b", "port", "country-b"),
  ];

  it("returns active models and ports only for their selected parent", () => {
    expect(activeReferenceOptions(values, "model", "make-a").map((item) => item.id)).toEqual(["model-a"]);
    expect(activeReferenceOptions(values, "port", "country-a").map((item) => item.id)).toEqual(["port-a"]);
  });

  describe("vehicle reference validation", () => {
    const refs = [
      { ...value("make-a", "make", null), name: "Make A" },
      { ...value("model-a", "model", "make-a"), name: "Model A" },
      { ...value("make-b", "make", null), name: "Make B" },
      { ...value("model-b", "model", "make-b"), name: "Model B" },
      { ...value("body-a", "body", null), name: "SUV" },
      { ...value("body-others", "body", null), name: "Others" },
      { ...value("condition-new", "condition", null), name: "New" },
      { ...value("condition-used", "condition", null), name: "Pre-owned" },
    ];
    const base = { make: "Make A", model: "Model A", body: "SUV", fuel: null, transmission: null, drivetrain: null };

    it("requires models to belong to the selected make and rejects unapproved specifications", () => {
      expect(validateVehicleReferences(refs, { ...base, model: "Model B" })).toContain("model belonging");
      expect(validateVehicleReferences(refs, { ...base, body: "Unknown" })).toContain("body style");
      expect(validateVehicleReferences(refs, base)).toBeNull();
    });

    it("requires a per-vehicle description for Others and rejects it for other body types", () => {
      expect(validateVehicleReferences(refs, { ...base, body: "Others" })).toContain("description");
      expect(validateVehicleReferences(refs, { ...base, body: "Others", body_description: "Three-wheeler" })).toBeNull();
      expect(validateVehicleReferences(refs, { ...base, body_description: "Three-wheeler" })).toContain("only allowed");
    });

    it("uses active database condition references and preserves unchanged legacy conditions", () => {
      expect(vehicleConditionReferenceValue("Pre-owned")).toBe("pre_owned");
      expect(vehicleConditionReferenceValue("Unknown")).toBeNull();
      expect(validateVehicleReferences(refs, { ...base, vehicle_condition: "new" })).toBeNull();
      const withoutNew = refs.filter((item) => item.name !== "New");
      expect(validateVehicleReferences(withoutNew, { ...base, vehicle_condition: "new" })).toContain("active vehicle condition");
      const legacy = { ...base, vehicle_condition: "new" as const };
      expect(validateVehicleReferences(withoutNew, legacy, legacy)).toBeNull();
    });

    it("preserves unchanged legacy values while validating changed values", () => {
      const legacy = { ...base, make: "Old Make", model: "Old Model", body: "Old Body" };
      expect(validateVehicleReferences(refs, legacy, legacy)).toBeNull();
      expect(validateVehicleReferences(refs, { ...legacy, model: "Model A" }, legacy)).toContain("model belonging");
      expect(validateVehicleReferences(refs, { ...legacy, body: null }, legacy)).toBeNull();
    });

    it("normalizes searchable aliases to their canonical body type when unambiguous", () => {
      const bodyTypes = [
        { ...value("sedan", "body", null), name: "Sedan", aliases: ["Saloon"] },
        { ...value("minivan", "body", null), name: "Minivan", aliases: ["People Carrier", "Ute"] },
        { ...value("mpv", "body", null), name: "MPV", aliases: ["People Carrier"] },
        { ...value("pickup", "body", null), name: "Pickup Truck", aliases: ["Ute"] },
        { ...value("utility", "body", null), name: "Coupe Utility", aliases: ["Ute"] },
      ];

      expect(canonicalBodyTypeReferenceName(bodyTypes, "Saloon", { make: null, model: null, trim: null })).toBe("Sedan");
      expect(canonicalBodyTypeReferenceName(bodyTypes, "People Carrier", { make: null, model: "MPV", trim: null })).toBe("MPV");
      expect(canonicalBodyTypeReferenceName(bodyTypes, "Ute", { make: null, model: "El Camino", trim: null })).toBe("Coupe Utility");
      expect(canonicalBodyTypeReferenceName(bodyTypes, "Ute", { make: null, model: null, trim: null })).toBeNull();
    });

    it("allows manual make and model or a manual model under a selected make", () => {
      const manualMake = { makeManual: true, modelManual: true, makeId: null, modelId: null };
      expect(validateVehicleReferences(refs, { ...base, make: "New Make", model: "New Model" }, undefined, manualMake)).toBeNull();
      expect(validateVehicleReferences(refs, { ...base, make: "New Make", model: "New Model", body: "Unknown" }, undefined, manualMake)).toContain("body style");
      expect(validateVehicleReferences(refs, { ...base, model: "New Model" }, undefined,
        { makeManual: false, modelManual: true, makeId: "make-a", modelId: null })).toBeNull();
      expect(validateVehicleReferences(refs, { ...base, model: "New Model" }, undefined,
        { makeManual: false, modelManual: true, makeId: "make-b", modelId: null })).toContain("model belonging");
      expect(validateVehicleReferences(refs, { ...base, make: "New Make" }, undefined,
        { makeManual: true, modelManual: false, makeId: null, modelId: null })).toContain("manually");
      expect(validateVehicleReferences(refs, { ...base, model: " " }, undefined, manualMake)).toContain("Enter a make");
    });
  });

  it("does not return children without the correct active parent", () => {
    expect(activeReferenceOptions(values, "model")).toEqual([]);
    expect(activeReferenceOptions(values, "model", "country-a")).toEqual([]);
    expect(activeReferenceOptions(values, "port", "country-b")).toEqual([]);
  });

  it("validates destination pairs while preserving unchanged legacy destinations", () => {
    expect(validateDestinationReferences(values, { country: "country-a", port: "port-a" })).toBeNull();
    expect(validateDestinationReferences(values, { country: "country-a", port: "port-b" })).toContain("port belonging");
    const legacy = { country: "  Legacy country  ", port: "Legacy port" };
    expect(validateDestinationReferences(values, legacy, legacy)).toBeNull();
    expect(validateDestinationReferences(values, { ...legacy, port: "port-a" }, legacy)).toContain("port belonging");
    expect(validateDestinationReferences(values, { country: "country-a", port: "New port" }, undefined, { country: false, port: true })).toBeNull();
    expect(validateDestinationReferences(values, { country: "New country", port: "New port" }, undefined, { country: true, port: true })).toBeNull();
    expect(validateDestinationReferences(values, { country: "New country", port: "port-a" }, undefined, { country: true, port: false })).toContain("manually");
    const unchanged = { country: "country-a", port: "port-a" };
    expect(validateDestinationReferences(values, unchanged, unchanged, { country: true, port: false })).toContain("manually");
  });
});
