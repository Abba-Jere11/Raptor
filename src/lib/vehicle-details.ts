import type { PublicVehicle } from "@/lib/db/types";

type VehicleDisplayFields = Pick<PublicVehicle, "year" | "make" | "model" | "trim">;

function cleanText(value: string | null | undefined) {
  return (value ?? "")
    .replace(/\s*\(([^()]*)\)\s*/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();
}

function comparable(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

export function vehicleDisplayTitle(vehicle: VehicleDisplayFields) {
  const make = cleanText(vehicle.make);
  let model = cleanText(vehicle.model);
  model = model.replace(new RegExp(`^${vehicle.year}(?:\\s+|$)`), "").trim();
  const makeKey = comparable(make);
  if (makeKey) {
    for (let end = 1; end <= model.length; end += 1) {
      if (comparable(model.slice(0, end)) === makeKey && (end === model.length || /[\s,.:–—-]/.test(model[end]))) {
        model = model.slice(end).replace(/^[\s,.:–—-]+/, "");
        break;
      }
    }
  }
  return [vehicle.year, make, model].filter(Boolean).join(" ");
}

export function vehicleSubtitle(vehicle: VehicleDisplayFields) {
  const trim = cleanText(vehicle.trim).replace(new RegExp(`^${vehicle.year}(?:\\s+|$)`), "").trim();
  if (!trim) return "";
  const trimKey = comparable(trim);
  if (!trimKey) return "";
  if (comparable(cleanText(vehicle.make)).includes(trimKey) || comparable(cleanText(vehicle.model)).includes(trimKey)) return "";
  return trim;
}

export function vehiclePhotoAlt(title: string, altText: string | null, index: number, flaw: string | null) {
  const alt = cleanText(altText);
  let description = alt;
  const titleKey = comparable(title);
  if (titleKey && comparable(description).startsWith(titleKey)) {
    for (let end = 1; end <= description.length; end += 1) {
      if (comparable(description.slice(0, end)) === titleKey && (end === description.length || /[\s,.:–—-]/.test(description[end]))) {
        description = description.slice(end).replace(/^[\s,.:–—-]+/, "");
        break;
      }
    }
  }
  const looksLikeFilename = /(?:^|[\s/\\])[^/\\]+\.(?:jpe?g|png|webp|avif|gif)$/i.test(description);
  const genericLabel = /^(?:cover|photo|photograph|image)(?:[\s_-]*\d+)?$/i.test(description);
  if (!description || looksLikeFilename || genericLabel) description = `vehicle photograph ${index + 1}`;
  return `${title}, ${description}${flaw ? `, noted flaw: ${cleanText(flaw)}` : ""}`;
}

export type VehicleStat = {
  key: "mileage" | "engine" | "power" | "transmission" | "drivetrain" | "year";
  label: string;
  value: string;
};

export function formatVehicleMileage(mileage: number, unit: "mi" | "km" = "mi") {
  return `${new Intl.NumberFormat("en-US").format(mileage)} ${unit}`;
}

export function vehicleStats(
  vehicle: Pick<PublicVehicle, "year" | "mileage" | "mileage_unit" | "engine" | "power" | "horsepower" | "horsepower_unit" | "transmission" | "drivetrain">,
): VehicleStat[] {
  const power = vehicle.horsepower === null
    ? cleanText(vehicle.power)
    : `${vehicle.horsepower} ${vehicle.horsepower_unit}`;
  const stats: VehicleStat[] = [
    { key: "mileage", label: "Mileage", value: formatVehicleMileage(vehicle.mileage, vehicle.mileage_unit) },
    { key: "engine", label: "Engine", value: cleanText(vehicle.engine) },
    { key: "power", label: "Power", value: power },
    { key: "transmission", label: "Transmission", value: cleanText(vehicle.transmission) },
    { key: "drivetrain", label: "Drivetrain", value: cleanText(vehicle.drivetrain) },
    { key: "year", label: "Year", value: String(vehicle.year) },
  ];
  return stats.filter((stat) => Boolean(stat.value));
}

export type VehicleFeatureGroup = {
  label: string;
  features: string[];
};

const FEATURE_CATEGORIES = [
  {
    label: "Performance & engineering",
    matches: /\b(engine|horsepower|hp|power|turbo|supercharg|v[0-9]|electric|hybrid|performance)\b/i,
  },
  {
    label: "Chassis & driving",
    matches: /\b(suspension|drivetrain|transmission|brake|steering|drive|differential|wheel|all-wheel|4wd|awd)\b/i,
  },
  {
    label: "Exterior",
    matches: /\b(exterior|paint|body|roof|spoiler|lighting|headlamp|tail.?light|finish|carbon[- ]fiber)\b/i,
  },
  {
    label: "Interior",
    matches: /\b(interior|leather|seat|upholstery|cabin|trim|stitch|wood|ambient lighting)\b/i,
  },
  {
    label: "Comfort & technology",
    matches: /\b(climate|heated|ventilated|massage|navigation|camera|audio|sound|infotainment|display|adaptive|cruise|connect|keyless|sensor|technology|comfort)\b/i,
  },
] as const;

export function groupVehicleFeatures(features: string[]): VehicleFeatureGroup[] {
  const grouped = new Map<string, string[]>();
  const seen = new Set<string>();

  for (const rawFeature of features) {
    const feature = cleanText(rawFeature);
    const key = feature.toLocaleLowerCase();
    if (!feature || seen.has(key)) continue;
    seen.add(key);

    const category = FEATURE_CATEGORIES.find((candidate) => candidate.matches.test(feature))?.label ?? "Additional features";
    const items = grouped.get(category) ?? [];
    items.push(feature);
    grouped.set(category, items);
  }

  return [...grouped].map(([label, items]) => ({ label, features: items }));
}

export function colourSwatch(description: string) {
  const value = description.toLocaleLowerCase();
  if (/\b(white|ivory|pearl|cream)\b/.test(value)) return "#ffffff";
  if (/\b(black|onyx|obsidian)\b/.test(value)) return "#24272b";
  if (/\b(silver|platinum)\b/.test(value)) return "#b7bcc2";
  if (/\b(grey|gray|graphite|charcoal)\b/.test(value)) return "#68717b";
  if (/\b(red|crimson|burgundy)\b/.test(value)) return "#c62838";
  if (/\b(blue|navy|cobalt)\b/.test(value)) return "#526b8b";
  if (/\b(beige|sand|tan|champagne)\b/.test(value)) return "#c6b69b";
  if (/\b(brown|saddle|cognac)\b/.test(value)) return "#80604a";
  if (/\b(green|olive)\b/.test(value)) return "#65745d";
  return "#e9eaec";
}
