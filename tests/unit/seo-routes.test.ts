import { beforeEach, describe, expect, it, vi } from "vitest";

const queryResults = vi.hoisted(() => ({
  vehicles: {
    data: [] as Array<{ slug: string | null; created_at: string | null }> | null,
    error: null as { message: string } | null,
  },
  guides: {
    data: [] as Array<{ slug: string | null; confirmed_on: string | null }> | null,
    error: null as { message: string } | null,
  },
  pages: {
    data: [] as Array<{ slug: string }> | null,
    error: null as { message: string } | null,
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "public_vehicles") {
        return {
          select: () => ({
            neq: () => ({
              order: () => Promise.resolve(queryResults.vehicles),
            }),
          }),
        };
      }
      if (table === "public_guides") {
        return {
          select: () => ({
            order: () => Promise.resolve(queryResults.guides),
          }),
        };
      }
      return {
        select: () => Promise.resolve(queryResults.pages),
      };
    },
  }),
}));

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";

describe("robots route", () => {
  it("allows public media while keeping private API paths disallowed", () => {
    const rules = robots().rules;
    if (!Array.isArray(rules)) throw new Error("Expected user-agent rules.");
    const wildcard = rules.find((rule) => rule.userAgent === "*");

    expect(wildcard?.allow).toEqual(["/", "/api/media/"]);
    expect(wildcard?.disallow).toContain("/api/");
    expect(wildcard?.disallow).toContain("/admin/");
    expect(wildcard?.disallow).toContain("/ceo/");
    expect(wildcard?.disallow).toContain("/auth/");
    expect(wildcard?.disallow).toContain("/sign-in/");
  });
});

describe("sitemap route", () => {
  beforeEach(() => {
    queryResults.vehicles = { data: [], error: null };
    queryResults.guides = { data: [], error: null };
    queryResults.pages = { data: [], error: null };
  });

  it("includes only published CMS pages and preserves public inventory and guide entries", async () => {
    queryResults.pages.data = [{ slug: "about" }];
    queryResults.vehicles.data = [{ slug: "available-vehicle", created_at: "2026-10-01T12:00:00.000Z" }];
    queryResults.guides.data = [{ slug: "published-guide", confirmed_on: "2026-11-20" }];

    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain("https://raptorsag.com/about");
    expect(urls).not.toContain("https://raptorsag.com/legal");
    expect(urls).toContain("https://raptorsag.com/inventory/available-vehicle");
    expect(urls).toContain("https://raptorsag.com/guides/published-guide");
    expect(urls.every((url) => url.startsWith("https://raptorsag.com/"))).toBe(true);
    expect(entries.find((entry) => entry.url.endsWith("/available-vehicle"))?.lastModified)
      .toEqual(new Date("2026-10-01T12:00:00.000Z"));
    expect(entries.find((entry) => entry.url.endsWith("/published-guide"))?.lastModified)
      .toEqual(new Date("2026-11-20T00:00:00.000Z"));
  });

  it.each([
    ["public vehicle", "vehicles"],
    ["published guide", "guides"],
    ["published page", "pages"],
  ] as const)("fails explicitly when the %s query fails", async (_label, source) => {
    queryResults[source].error = { message: "query failed" };

    await expect(sitemap()).rejects.toThrow(`Could not load ${source === "vehicles" ? "public vehicles" : source === "guides" ? "published guides" : "published pages"} for sitemap: query failed`);
  });
});
