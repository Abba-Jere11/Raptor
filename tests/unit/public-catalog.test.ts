import { describe, expect, it, vi } from "vitest";

const range = vi.hoisted(() => vi.fn());
const searchQuery = vi.hoisted(() => ({
  or: vi.fn(),
  eq: vi.fn(),
  gte: vi.fn(),
  lte: vi.fn(),
  order: vi.fn(),
  limit: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: (columns: string) => columns === "*"
        ? searchQuery
        : { order: () => ({ range }) },
    }),
  }),
}));

import { loadFilterOptions, loadInventory } from "@/lib/public-catalog";
import { parseInventorySearch } from "@/lib/inventory";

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

  it("searches body style through the main inventory search query", async () => {
    searchQuery.or.mockReturnValue(searchQuery);
    searchQuery.order.mockReturnValue(searchQuery);
    searchQuery.limit.mockResolvedValue({ data: [], count: 0, error: null });

    await loadInventory(parseInventorySearch({ q: "SUV" }));

    expect(searchQuery.or).toHaveBeenCalledWith(
      "make.ilike.%SUV%,model.ilike.%SUV%,body.ilike.%SUV%,trim.ilike.%SUV%",
    );
  });
});
