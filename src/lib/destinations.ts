import type { DestinationStatus, PublicDestinationRate } from "@/lib/db/types";
import { formatDate, formatMoney } from "@/lib/format";

export type DestinationPanelState =
  | { kind: "not-served" }
  | { kind: "confirm" }
  | { kind: "estimate"; rates: PublicDestinationRate[] };

/**
 * Three honest public states (Part 1 §4.5).
 * A dated estimate is shown only for Open ports with a currently valid rate.
 * Confirm each time, Not served, expired rates and missing rates never invent a figure.
 */
export function destinationPanelState(
  status: DestinationStatus | null | undefined,
  rates: PublicDestinationRate[] = [],
): DestinationPanelState {
  if (status === "not_served") return { kind: "not-served" };
  if (status === "open" && rates.length > 0) return { kind: "estimate", rates };
  return { kind: "confirm" };
}

export function destinationPanelHeadline(state: DestinationPanelState): string {
  if (state.kind === "not-served") return "Not currently exported there";
  if (state.kind === "confirm") return "We will confirm";
  if (state.rates.length === 1) {
    const r = state.rates[0];
    return `Estimate ${formatMoney({ cents: r.low_cents, currency: "USD" })} – ${formatMoney({ cents: r.high_cents, currency: "USD" })} by ${r.method}`;
  }
  return "Estimate available";
}

export function destinationPanelDetail(state: DestinationPanelState): string {
  if (state.kind === "not-served") {
    return "Raptors does not currently ship there. Ask us anyway and we will tell you honestly what is possible.";
  }
  if (state.kind === "confirm") {
    return "We confirm shipping to this port with you before quoting. Final requirements are set by your country's customs authority. We never calculate import duty.";
  }
  const latest = state.rates.find((r) => r.confirmed_on) ?? state.rates[0];
  const confirmed = latest.confirmed_on ? ` Estimate, confirmed ${formatDate(latest.confirmed_on)}.` : "";
  return `${confirmed} Final requirements are set by your country's customs authority. We never calculate import duty.`.trim();
}

export function rateTransitLabel(rate: Pick<PublicDestinationRate, "transit_min_days" | "transit_max_days">): string | null {
  if (rate.transit_min_days == null) return null;
  if (rate.transit_max_days == null || rate.transit_max_days === rate.transit_min_days) {
    return `${rate.transit_min_days} days transit`;
  }
  return `${rate.transit_min_days}–${rate.transit_max_days} days transit`;
}

export const SHIPPING_METHOD_OPTIONS = ["Container", "RoRo", "Other"] as const;
