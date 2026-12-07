import { describe, expect, it } from "vitest";
import { isValidIsoDate } from "@/lib/validation";

describe("calendar date validation", () => {
  it("accepts valid calendar dates and rejects impossible or malformed dates", () => {
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    for (const date of ["2025-02-29", "2026-04-31", "2026-13-01", "0000-01-01", "2026-1-01"]) {
      expect(isValidIsoDate(date)).toBe(false);
    }
  });
});
