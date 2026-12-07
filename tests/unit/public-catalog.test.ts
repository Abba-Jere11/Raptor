import { describe, expect, it, vi } from "vitest";

const range = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from: () => ({ select: () => ({ order: () => ({ range }) }) }) }),
}));

import { loadFilterOptions } from "@/lib/public-catalog";

describe("inventory filter options", () => {
  it("includes published vehicles beyond the first database page", async () => {
    const first = { make: "Existing", model: "One", body: null, fuel: null, transmission: null, drivetrain: null, exterior: null, title_status: "clean", location: null };
    const later = { ...first, make: "Later make", model: "Later model", body: "Wagon" };
    range.mockResolvedValueOnce({ data: Array(1000).fill(first), error: null });
    range.mockResolvedValueOnce({ data: [later], error: null });
    const options = await loadFilterOptions();
    expect(options.makes).toContain("Later make");
    expect(options.models).toContainEqual({ make: "Later make", model: "Later model" });
    expect(options.bodies).toContain("Wagon");
    expect(range).toHaveBeenNthCalledWith(1, 0, 999);
    expect(range).toHaveBeenNthCalledWith(2, 1000, 1999);
  });

  it("surfaces an error from a later page", async () => {
    range.mockReset();
    range.mockResolvedValueOnce({ data: Array(1000).fill({}), error: null });
    range.mockResolvedValueOnce({ data: null, error: { message: "Failed to read options" } });
    await expect(loadFilterOptions()).rejects.toThrow("Failed to read options");
  });
});
