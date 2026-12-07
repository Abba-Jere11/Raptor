import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    agentUpgrade: "security",
    authInterrupts: true,
    cpus: 2,
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.raptorsag.com" }],
        destination: "https://raptorsag.com/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    const privateRoutes = ["/admin/:path*", "/ceo/:path*", "/sign-in/:path*", "/auth/:path*", "/prototype/:path*"];
    return privateRoutes.map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" }],
    }));
  },
  outputFileTracingIncludes: {
    "/ceo/**": ["src/lib/pdf/fonts/**/*", "public/brand/lockup-light.png"],
  },
};

export default nextConfig;
