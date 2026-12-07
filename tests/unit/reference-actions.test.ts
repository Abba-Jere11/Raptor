import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireStaff: vi.fn(), update: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireStaff: mocks.requireStaff }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({ update: mocks.update }),
  }),
}));

import { updateReference } from "@/lib/reference-actions";

function form() {
  const data = new FormData();
  data.set("name", "Auto Union");
  data.set("status", "active");
  return data;
}

describe("reference alias management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireStaff.mockResolvedValue({});
    mocks.update.mockReturnValue({ eq: () => ({ select: () => ({ single: async () => ({ error: null }) }) }) });
  });

  it("saves explicit aliases for authorised managers", async () => {
    const data = form();
    data.set("aliases", "Auto-Union\n DKW ");
    expect(await updateReference("id", {}, data)).toEqual({ ok: "Reference value saved." });
    expect(mocks.requireStaff).toHaveBeenCalledWith(["ceo", "administrator"]);
    expect(mocks.update).toHaveBeenCalledWith({ name: "Auto Union", active: true, aliases: ["Auto-Union", "DKW"] });
  });

  it("does not erase aliases when an older form omits them", async () => {
    await updateReference("id", {}, form());
    expect(mocks.update).toHaveBeenCalledWith({ name: "Auto Union", active: true });
  });

  it("rejects duplicate aliases and unauthorised updates", async () => {
    const data = form();
    data.set("aliases", "Auto-Union\nAUTO-UNION");
    expect(await updateReference("id", {}, data)).toHaveProperty("error");
    expect(mocks.update).not.toHaveBeenCalled();
    mocks.requireStaff.mockRejectedValue(new Error("not authorised"));
    await expect(updateReference("id", {}, form())).rejects.toThrow("not authorised");
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
