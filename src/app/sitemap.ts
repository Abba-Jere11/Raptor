import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";

const BASE_URL = "https://raptorsag.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const admin = createAdminClient();
  const [{ data: vehicles }, { data: guides }] = await Promise.all([
    admin
      .from("public_vehicles")
      .select("slug, created_at")
      .neq("status", "sold")
      .order("created_at", { ascending: false }),
    admin
      .from("public_guides")
      .select("slug, confirmed_on")
      .order("confirmed_on", { ascending: false }),
  ]);

  const entries: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/inventory`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/contact`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/about`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE_URL}/guides`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${BASE_URL}/faqs`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/legal`, changeFrequency: "yearly", priority: 0.3 },
  ];

  for (const vehicle of vehicles ?? []) {
    if (!vehicle.slug) continue;
    entries.push({
      url: `${BASE_URL}/inventory/${encodeURIComponent(vehicle.slug)}`,
      lastModified: vehicle.created_at ? new Date(vehicle.created_at) : undefined,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  for (const guide of guides ?? []) {
    if (!guide.slug) continue;
    entries.push({
      url: `${BASE_URL}/guides/${encodeURIComponent(guide.slug)}`,
      lastModified: guide.confirmed_on ? new Date(`${guide.confirmed_on}T00:00:00.000Z`) : undefined,
      changeFrequency: "monthly",
      priority: 0.5,
    });
  }

  return entries;
}
