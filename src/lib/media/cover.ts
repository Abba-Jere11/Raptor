import { BUCKETS, mediaFileUrl } from "@/lib/media/files";
import type { VehicleEmailImage } from "@/lib/email/render";
import { createAdminClient } from "@/lib/supabase/admin";

/** Cover (or first ready photo) as a PNG/WebP buffer for PDF embedding. */
export async function loadVehicleCoverBuffer(vehicleId: string): Promise<Buffer | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("vehicle_media")
    .select("id, rendition_path, thumb_path")
    .eq("vehicle_id", vehicleId)
    .eq("kind", "photo")
    .eq("status", "ready")
    .order("is_cover", { ascending: false })
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();
  const storagePath = data?.rendition_path || data?.thumb_path;
  if (!storagePath) return null;
  const downloaded = await admin.storage.from(BUCKETS.renditions).download(storagePath);
  if (downloaded.error || !downloaded.data) return null;
  return Buffer.from(await downloaded.data.arrayBuffer());
}

/** Public gallery URL for emails when a ready cover exists. */
export async function loadVehicleCoverPublicUrl(vehicleId: string, siteUrl: string): Promise<string | null> {
  const { primary } = await loadVehicleEmailImages(vehicleId, siteUrl);
  return primary?.url ?? null;
}

/** Public primary and up to two additional ready vehicle photos for customer emails. */
export async function loadVehicleEmailImages(
  vehicleId: string,
  siteUrl: string,
): Promise<{ primary: VehicleEmailImage | null; additional: VehicleEmailImage[] }> {
  let origin: URL;
  try {
    origin = new URL(siteUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an absolute URL to serve customer email images.");
  }
  const localDevelopment = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(origin.hostname);
  if (origin.protocol !== "https:" && !(localDevelopment && origin.protocol === "http:")) {
    throw new Error("Customer email image URLs require a public HTTPS site URL.");
  }
  if (origin.username || origin.password) {
    throw new Error("NEXT_PUBLIC_SITE_URL must not include URL credentials.");
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("vehicle_media")
    .select("id,alt_text,rendition_path,thumb_path")
    .eq("vehicle_id", vehicleId)
    .eq("kind", "photo")
    .eq("status", "ready")
    .order("is_cover", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(3);
  if (error) throw new Error(`Vehicle email photos could not be loaded: ${error.message}`);

  const images = (data ?? [])
    .filter((image) => image.rendition_path || image.thumb_path)
    .map((image) => ({
      url: `${origin.origin}${mediaFileUrl(image.id, "email")}`,
      alt: image.alt_text,
    }));
  return {
    primary: images[0] ?? null,
    additional: images.slice(1, 3),
  };
}
