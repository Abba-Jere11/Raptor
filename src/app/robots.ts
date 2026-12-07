import type { MetadataRoute } from "next";

const BASE_URL = "https://raptorsag.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/ceo/", "/auth/", "/sign-in/", "/api/", "/prototype/"],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
