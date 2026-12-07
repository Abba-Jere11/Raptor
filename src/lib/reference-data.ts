import type { Destination, FormReferenceCategory, FormReferenceValue, Vehicle } from "@/lib/db/types";

export const REFERENCE_CATEGORIES: { value: FormReferenceCategory; label: string; parent: FormReferenceCategory | null }[] = [
  { value: "make", label: "Vehicle makes", parent: null },
  { value: "model", label: "Vehicle models", parent: "make" },
  { value: "body", label: "Body styles", parent: null },
  { value: "fuel", label: "Fuel types", parent: null },
  { value: "transmission", label: "Transmissions", parent: null },
  { value: "drivetrain", label: "Drivetrains", parent: null },
  { value: "condition", label: "Vehicle conditions", parent: null },
  { value: "country", label: "Countries", parent: null },
  { value: "port", label: "Ports", parent: "country" },
  { value: "shipping_method", label: "Shipping methods", parent: null },
];

export function referenceCategory(value: string) {
  return REFERENCE_CATEGORIES.find((category) => category.value === value);
}

export function referenceMatches(value: FormReferenceValue, query: string) {
  const search = query.trim().toLocaleLowerCase();
  return [value.name, ...(value.aliases ?? [])].some((text) => text.toLocaleLowerCase().includes(search));
}

export function activeReferenceOptions(values: FormReferenceValue[], category: FormReferenceCategory, parentId: string | null = null) {
  const definition = referenceCategory(category);
  if (!definition || Boolean(definition.parent) !== Boolean(parentId)) return [];
  if (parentId && !values.some((value) => value.id === parentId && value.category === definition.parent && value.active)) return [];
  return values.filter((value) => value.active && value.category === category && value.parent_id === parentId);
}

type VehicleReferences = Pick<Vehicle, "make" | "model" | "body" | "fuel" | "transmission" | "drivetrain">;

export function validateVehicleReferences(
  values: FormReferenceValue[], next: VehicleReferences, current?: VehicleReferences,
  selection: { makeManual: boolean; modelManual: boolean; makeId: string | null; modelId: string | null } = {
    makeManual: false, modelManual: false, makeId: null, modelId: null,
  },
): string | null {
  if ([next.make, next.model].some((value) => !value.trim() || Array.from(value).length > 120)) {
    return "Enter a make and model of up to 120 characters.";
  }
  if (selection.makeManual && (!selection.modelManual || selection.makeId || selection.modelId)) {
    return "Enter the model manually for a manual make.";
  }
  if (selection.modelManual && selection.modelId) return "A manual model cannot have a catalogue selection.";
  if ((!current || next.make !== current.make || next.model !== current.model) && !selection.makeManual) {
    const make = activeReferenceOptions(values, "make").find((item) => item.name === next.make && (!selection.makeId || item.id === selection.makeId));
    if (!make || (!selection.modelManual && !activeReferenceOptions(values, "model", make.id)
      .some((item) => item.name === next.model && (!selection.modelId || item.id === selection.modelId)))) {
      return "Choose an active make and a model belonging to that make.";
    }
  }
  const fields = [
    ["body", "body", "Choose an active body style."],
    ["fuel", "fuel", "Choose an active fuel type."],
    ["transmission", "transmission", "Choose an active transmission."],
    ["drivetrain", "drivetrain", "Choose an active drivetrain."],
  ] as const;
  for (const [field, category, message] of fields) {
    if (next[field] && (!current || next[field] !== current[field])
      && !activeReferenceOptions(values, category).some((item) => item.name === next[field])) return message;
  }
  return null;
}

type DestinationReferences = Pick<Destination, "country" | "port">;

export function validateDestinationReferences(
  values: FormReferenceValue[],
  next: DestinationReferences,
  current?: DestinationReferences,
  manual: { country: boolean; port: boolean } = { country: false, port: false },
): string | null {
  if (manual.country) return manual.port ? null : "Enter the port manually for this country.";
  if (current && next.country === current.country && next.port === current.port) return null;
  const country = activeReferenceOptions(values, "country").find((item) => item.name === next.country);
  if (country && manual.port) return null;
  if (!country || !activeReferenceOptions(values, "port", country.id).some((item) => item.name === next.port)) {
    return "Choose an active country and a port belonging to that country.";
  }
  return null;
}
