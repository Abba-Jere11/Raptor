import type { MetadataRoute } from "next";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/seo";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const admin = createAdminClient();
  const [vehiclesResult, guidesResult, pagesResult] = await Promise.all([
    admin
      .from("public_vehicles")
      .select("slug, created_at")
      .neq("status", "sold")
      .order("created_at", { ascending: false }),
    admin
      .from("public_guides")
      .select("slug, confirmed_on")
      .order("confirmed_on", { ascending: false }),
    admin.from("public_site_pages").select("slug"),
  ]);

  if (vehiclesResult.error) {
    throw new Error(`Could not load public vehicles for sitemap: ${vehiclesResult.error.message}`);
  }
  if (guidesResult.error) {
    throw new Error(`Could not load published guides for sitemap: ${guidesResult.error.message}`);
  }
  if (pagesResult.error) {
    throw new Error(`Could not load published pages for sitemap: ${pagesResult.error.message}`);
  }

  const publishedPageSlugs = new Set((pagesResult.data ?? []).map(({ slug }) => slug));
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}${routes.inventory}`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}${routes.contact}`, changeFrequency: "monthly", priority: 0.7 },
    ...(publishedPageSlugs.has("about")
      ? [{ url: `${SITE_URL}${routes.about}`, changeFrequency: "monthly" as const, priority: 0.7 }]
      : []),
    { url: `${SITE_URL}${routes.guides}`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}${routes.faqs}`, changeFrequency: "monthly", priority: 0.6 },
    ...(publishedPageSlugs.has("legal")
      ? [{ url: `${SITE_URL}${routes.legal}`, changeFrequency: "yearly" as const, priority: 0.3 }]
      : []),
  ];

  for (const vehicle of vehiclesResult.data ?? []) {
    if (!vehicle.slug) continue;
    entries.push({
      url: `${SITE_URL}${routes.vehicle(encodeURIComponent(vehicle.slug))}`,
      lastModified: vehicle.created_at ? new Date(vehicle.created_at) : undefined,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  for (const guide of guidesResult.data ?? []) {
    if (!guide.slug) continue;
    entries.push({
      url: `${SITE_URL}${routes.guide(encodeURIComponent(guide.slug))}`,
      lastModified: guide.confirmed_on ? new Date(`${guide.confirmed_on}T00:00:00.000Z`) : undefined,
      changeFrequency: "monthly",
      priority: 0.5,
    });
  }

  return entries;
}
