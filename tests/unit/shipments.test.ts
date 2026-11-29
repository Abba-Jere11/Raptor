import { describe, expect, it } from "vitest";
import { deadline72hFromCutoff, deadlineFlag, isStale } from "@/lib/shipments";

describe("72-hour deadline", () => {
  it("is always cut-off minus 72 hours", () => {
    expect(deadline72hFromCutoff("2026-11-06T14:00:00.000Z")).toBe("2026-11-03T14:00:00.000Z");
    expect(deadline72hFromCutoff("2026-11-01T00:00:00.000Z")).toBe("2026-10-29T00:00:00.000Z");
  });

  it("flags missed, soon and ok from the cut-off", () => {
    const cutoff = "2026-11-10T12:00:00.000Z";
    const now = Date.parse("2026-11-08T12:00:00.000Z");
    expect(deadlineFlag(null, "preparing_documents", now)).toBe("none");
    expect(deadlineFlag(cutoff, "preparing_documents", Date.parse("2026-11-08T13:00:00.000Z"))).toBe("missed");
    expect(deadlineFlag(cutoff, "preparing_documents", Date.parse("2026-11-06T12:00:00.000Z"))).toBe("soon");
    expect(deadlineFlag(cutoff, "preparing_documents", Date.parse("2026-11-01T12:00:00.000Z"))).toBe("ok");
    expect(deadlineFlag(cutoff, "released", Date.parse("2026-11-20T12:00:00.000Z"))).toBe("ok");
  });
});

describe("stale reminder", () => {
  it("is stale after three days unless released", () => {
    const last = "2026-11-01T00:00:00.000Z";
    const now = Date.parse("2026-11-04T00:00:00.000Z");
    expect(isStale(last, "at_sea", now)).toBe(true);
    expect(isStale(last, "released", now)).toBe(false);
    expect(isStale("2026-11-03T12:00:00.000Z", "at_sea", now)).toBe(false);
  });
});
