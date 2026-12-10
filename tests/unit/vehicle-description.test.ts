import { describe, expect, it } from "vitest";
import { sanitizeVehicleDescription } from "@/lib/vehicle-description";

describe("vehicle descriptions", () => {
  it("preserves supported formatting and removes unsafe markup", () => {
    const description = sanitizeVehicleDescription(
      '<p><strong>Premium</strong> character</p><script>alert(1)</script><a href="javascript:alert(1)">unsafe</a>',
    );

    expect(description).toContain("<strong>Premium</strong>");
    expect(description).not.toContain("<script");
    expect(description).not.toContain("javascript:");
  });

  it("keeps existing plain-text paragraphs readable", () => {
    expect(sanitizeVehicleDescription("First paragraph.\n\nSecond line.")).toBe(
      "<p>First paragraph.</p><p>Second line.</p>",
    );
  });
});
