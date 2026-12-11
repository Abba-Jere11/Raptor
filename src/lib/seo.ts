import type { Metadata } from "next";

export const SITE_URL = "https://raptorsag.com";

export const DEFAULT_DESCRIPTION =
  "Discover premium and luxury vehicles at Raptors Auto Group. Explore our vehicle inventory, request a quotation, or let us source your preferred vehicle.";

export const VEHICLE_DESCRIPTION_MAX = 160;

export const PUBLIC_ROBOTS = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
} satisfies NonNullable<Metadata["robots"]>;
