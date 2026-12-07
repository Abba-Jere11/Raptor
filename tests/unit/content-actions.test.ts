import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireStaff: async () => ({ staff: { id: "staff", role: "administrator" } }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { createGuide, saveSettings } from "@/lib/content-actions";

describe("website form validation", () => {
  it("checks the existing company year and international WhatsApp rules", async () => {
    const form = new FormData();
    form.set("year_started", "1899");
    expect(await saveSettings({}, form)).toEqual({ error: "Enter a year from 1900 to 2100, or leave it blank." });
    form.set("year_started", "2020");
    form.set("whatsapp_e164", "not a number");
    expect(await saveSettings({}, form)).toEqual({ error: "Enter WhatsApp in international format, starting with + and the country code." });
  });

  it("rejects invalid guide reading times and impossible dates before saving", async () => {
    const form = new FormData();
    form.set("slug", "example-guide");
    form.set("title", "Example guide");
    form.set("minutes", "61");
    expect(await createGuide({}, form)).toEqual({ error: "Enter reading minutes from 1 to 60, or leave it blank." });
    form.set("minutes", "5");
    form.set("confirmed_on", "2025-02-29");
    expect(await createGuide({}, form)).toEqual({ error: "Enter a valid confirmation date." });
  });
});
