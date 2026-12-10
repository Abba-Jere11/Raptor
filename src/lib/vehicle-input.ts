import type { CostKind, TitleStatus } from "@/lib/db/types";
import { parseDollars } from "@/lib/quotes";

const COST_KINDS: readonly CostKind[] = ["purchase", "platform_fees", "transport", "repair", "other"];

function dollars(value: string) {
  const cents = parseDollars(value);
  return cents !== null && Number.isSafeInteger(cents) ? cents : null;
}

export function parseVehicleNumbers(form: FormData, allowIncomplete = false):
  | { error: string }
  | { vin: string | null; year: number | null; mileage: number; price_cents: number; title_status: TitleStatus } {
  const vin = String(form.get("vin") ?? "").trim().toUpperCase();
  if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return { error: "Enter a valid 17-character VIN, or leave it blank." };
  const rawYear = String(form.get("year") ?? "").trim();
  const year = rawYear ? Number(rawYear) : null;
  if ((!allowIncomplete && year === null) || (year !== null && (!/^\d{4}$/.test(rawYear) || year < 1900 || year > 2100))) {
    return { error: "Enter a year from 1900 to 2100." };
  }
  const rawMileage = String(form.get("mileage") ?? "").trim();
  const mileage = allowIncomplete && !rawMileage ? 0 : Number(rawMileage);
  if ((!allowIncomplete || rawMileage) && (!/^\d+$/.test(rawMileage) || !Number.isSafeInteger(mileage) || mileage > 2147483647)) {
    return { error: "Enter a non-negative whole number of miles." };
  }
  const rawPrice = String(form.get("price") ?? "").trim();
  const price = allowIncomplete && !rawPrice ? 0 : dollars(rawPrice);
  if (price === null) return { error: "Enter a valid price in US dollars with at most two decimal places." };
  const title = String(form.get("title_status") ?? "pending");
  if (title !== "clean" && title !== "rebuilt" && title !== "pending") return { error: "Choose a valid title status." };
  return { vin: vin || null, year, mileage, price_cents: price, title_status: title };
}

export function parseVehicleCost(form: FormData): { error: string } | { kind: CostKind; amount_cents: number } {
  const kind = String(form.get("kind") ?? "");
  const selectedKind = COST_KINDS.find((option) => option === kind);
  if (!selectedKind) return { error: "Choose a valid cost kind." };
  const amount = dollars(String(form.get("amount") ?? ""));
  if (amount === null) return { error: "Enter a valid amount in US dollars with at most two decimal places." };
  return { kind: selectedKind, amount_cents: amount };
}
