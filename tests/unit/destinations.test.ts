import { describe, expect, it } from "vitest";
import { destinationPanelHeadline, destinationPanelState } from "@/lib/destinations";
import type { PublicDestinationRate } from "@/lib/db/types";

const rate = (over: Partial<PublicDestinationRate> = {}): PublicDestinationRate => ({
  id: "r1",
  destination_id: "d1",
  method: "Container",
  low_cents: 2900_00,
  high_cents: 3600_00,
  currency: "USD",
  transit_min_days: 20,
  transit_max_days: 28,
  valid_from: "2026-01-01",
  valid_until: "2026-12-31",
  confirmed_on: "2026-11-01",
  ...over,
});

describe("destination panel honest states", () => {
  it("says We will confirm when there is no valid rate", () => {
    expect(destinationPanelState("open", [])).toEqual({ kind: "confirm" });
    expect(destinationPanelState("confirm_each_time", [rate()])).toEqual({ kind: "confirm" });
    expect(destinationPanelState(null, [rate()])).toEqual({ kind: "confirm" });
    expect(destinationPanelHeadline({ kind: "confirm" })).toBe("We will confirm");
  });

  it("shows an estimate only for Open ports with a current rate", () => {
    const state = destinationPanelState("open", [rate()]);
    expect(state.kind).toBe("estimate");
    expect(destinationPanelHeadline(state)).toContain("Estimate");
    expect(destinationPanelHeadline(state)).toContain("$2,900");
    expect(destinationPanelHeadline(state)).toContain("$3,600");
  });

  it("never estimates a Not served port even if a rate row exists", () => {
    expect(destinationPanelState("not_served", [rate()])).toEqual({ kind: "not-served" });
    expect(destinationPanelHeadline({ kind: "not-served" })).toBe("Not currently exported there");
  });
});
