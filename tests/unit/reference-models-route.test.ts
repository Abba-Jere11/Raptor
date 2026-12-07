import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: mocks.rpc }),
}));

import { GET } from "@/app/api/reference-models/route";

const make = "00000000-0000-0000-0000-000000000001";

describe("vehicle model search endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests a make-scoped search and returns a bounded page", async () => {
    const items = Array.from({ length: 51 }, (_, index) => ({
      id: String(index), name: `Model ${index}`, parent_id: make, aliases: [],
    }));
    mocks.rpc.mockResolvedValue({ data: items, error: null });
    const response = await GET(new Request(`http://localhost/api/reference-models?make=${make}&q=alias&page=1`));
    expect(mocks.rpc).toHaveBeenCalledWith("search_active_vehicle_models", {
      p_make_id: make, p_search: "alias", p_offset: 50,
    });
    expect(await response.json()).toEqual({ items: items.slice(0, 50), hasMore: true });
  });

  it("rejects malformed or out-of-range searches without querying", async () => {
    for (const query of ["make=invalid", `make=${make}&page=201`, `make=${make}&q=${"a".repeat(121)}`]) {
      const response = await GET(new Request(`http://localhost/api/reference-models?${query}`));
      expect(response.status).toBe(400);
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("surfaces database errors instead of returning an empty catalogue", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "unavailable" } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await GET(new Request(`http://localhost/api/reference-models?make=${make}`));
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "Could not load models. Please try again." });
    } finally {
      log.mockRestore();
    }
  });
});
