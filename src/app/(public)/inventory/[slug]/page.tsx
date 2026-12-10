import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { StatusChip } from "@/components/ui/Chip";
import { VehicleActions } from "@/components/enquiry/VehicleActions";
import { VehicleDetailsProvider } from "@/components/inventory/VehicleDetailsState";
import { VehicleActionBars, VehicleShippingSelector } from "@/components/inventory/VehicleDetailInteractions";
import { VehicleFeatureList } from "@/components/inventory/VehicleFeatureList";
import { VehicleGallery } from "@/components/inventory/VehicleGallery";
import {
  RelatedVehicles,
  VehicleColourFinish,
  VehicleDocumentsTrust,
  VehicleFinalCta,
  VehicleOverview,
  VehicleShippingSteps,
  VehicleStatsStrip,
} from "@/components/inventory/VehicleDetailSections";
import { VehicleSpecs } from "@/components/inventory/VehicleSpecs";
import { formatMoney } from "@/lib/format";
import { titleStatusLabel } from "@/lib/inventory";
import { mediaFileUrl } from "@/lib/media/files";
import { loadPublicDestinationRates, loadPublicDestinations, loadVehiclePage } from "@/lib/public-catalog";
import { loadChrome, whatsappHref } from "@/lib/public-content";
import { loadActiveReferences } from "@/lib/reference-queries";
import { routes } from "@/lib/routes";
import { SITE_URL } from "@/lib/seo";
import { groupVehicleFeatures, vehicleDisplayTitle, vehiclePhotoAlt, vehicleStats, vehicleSubtitle } from "@/lib/vehicle-details";
import { formatVehicleMileage } from "@/lib/vehicle-details";
import { sanitizeVehicleDescription } from "@/lib/vehicle-description";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ quote?: string | string[] }>;
};

const getVehicle = cache((slug: string) => loadVehiclePage(slug));

function priceFor(vehicle: NonNullable<Awaited<ReturnType<typeof getVehicle>>>["vehicle"]) {
  return formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency });
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getVehicle(slug);
  if (!page) {
    return {
      title: "Vehicle not found",
      robots: { index: false, follow: false },
    };
  }

  const { vehicle, photos } = page;
  const title = vehicleDisplayTitle(vehicle);
  const canonical = new URL(routes.vehicle(vehicle.slug), SITE_URL).toString();
  const cover = photos.find((photo) => photo.is_cover) ?? photos[0];
  const description = [
    `Explore the ${title} at Raptors Auto Group.`,
    vehicle.mileage > 0 ? formatVehicleMileage(vehicle.mileage, vehicle.mileage_unit) : null,
    vehicle.location,
    vehicle.status === "sold" ? "This vehicle has been sold." : null,
  ].filter(Boolean).join(" ");
  const image = cover ? new URL(mediaFileUrl(cover.id, "gallery"), SITE_URL).toString() : null;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      url: canonical,
      title: `${title} | Raptors Auto Group`,
      description,
      ...(image ? { images: [{ url: image, alt: vehiclePhotoAlt(title, cover.alt_text, 0, cover.flaw_label) }] } : {}),
    },
    twitter: image ? { card: "summary_large_image", images: [image] } : { card: "summary" },
  };
}

export default async function VehiclePage({ params, searchParams }: PageProps) {
  const queryPromise: Promise<{ quote?: string | string[] }> = searchParams ?? Promise.resolve({});
  const [{ slug }, query] = await Promise.all([params, queryPromise]);
  const page = await getVehicle(slug);
  if (!page) notFound();

  const [destinations, destinationRates, chrome, references] = await Promise.all([
    loadPublicDestinations(),
    loadPublicDestinationRates(),
    loadChrome(),
    loadActiveReferences(["country", "port"]),
  ]);

  const { vehicle, photos, frames, videoUrl, documents, similar } = page;
  const title = vehicleDisplayTitle(vehicle);
  const subtitle = vehicleSubtitle(vehicle);
  const price = priceFor(vehicle);
  const cover = photos.find((photo) => photo.is_cover) ?? photos[0] ?? null;
  const status = vehicle.status;
  const canQuote = status === "available";
  const photoProps = photos.map((photo, index) => ({
    id: photo.id,
    alt: vehiclePhotoAlt(title, photo.alt_text, index, photo.flaw_label),
    flaw: photo.flaw_label,
  }));
  const frameProps = frames
    .sort((a, b) => (a.frame_index ?? a.sort_order) - (b.frame_index ?? b.sort_order))
    .map((frame, index) => ({
      id: frame.id,
      alt: vehiclePhotoAlt(title, frame.alt_text, index, frame.flaw_label),
    }));
  const supportingPhotos = photos.filter((photo) => photo.id !== cover?.id).slice(0, 2);
  const features = vehicle.features ?? [];
  const featureGroups = groupVehicleFeatures(features);
  const stats = vehicleStats(vehicle);
  const descriptionHtml = sanitizeVehicleDescription(vehicle.description ?? "");
  const guideHref = chrome.nav.some((item) => item.href === routes.guides) ? routes.guides : undefined;
  const whatsappUrl = chrome.whatsapp ? whatsappHref(chrome.whatsapp) : null;
  const titleLabel = titleStatusLabel(vehicle.title_status);
  const initialQuote = canQuote && query?.quote === "1";
  const hasFinishes = Boolean(vehicle.exterior?.trim() || vehicle.interior?.trim());
  const hasFeatures = featureGroups.length > 0;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Vehicle",
    name: title,
    description: vehicle.description || undefined,
    image: cover ? new URL(mediaFileUrl(cover.id, "gallery"), SITE_URL).toString() : undefined,
    sku: vehicle.stock_number || undefined,
    brand: { "@type": "Brand", name: vehicle.make },
    model: vehicle.model,
    vehicleConfiguration: vehicle.trim || undefined,
    modelDate: String(vehicle.year),
    mileageFromOdometer: {
      "@type": "QuantitativeValue",
      value: vehicle.mileage,
      unitCode: "SMI",
    },
    vehicleTransmission: vehicle.transmission || undefined,
    fuelType: vehicle.fuel || undefined,
    vehicleEngine: vehicle.engine ? { "@type": "EngineSpecification", name: vehicle.engine } : undefined,
    vehicleInteriorColor: vehicle.interior || undefined,
    color: vehicle.exterior || undefined,
    offers: {
      "@type": "Offer",
      url: new URL(routes.vehicle(vehicle.slug), SITE_URL).toString(),
      priceCurrency: vehicle.currency,
      price: vehicle.price_cents / 100,
      availability: `https://schema.org/${status === "available" ? "InStock" : status === "reserved" ? "LimitedAvailability" : "OutOfStock"}`,
      seller: {
        "@type": "Organization",
        name: "Raptors Auto Group",
        url: SITE_URL,
      },
    },
  };

  return (
    <VehicleDetailsProvider initialQuote={initialQuote}>
      <main className={`vehicle-detail-page overflow-x-clip ${canQuote ? "pb-24 lg:pb-0" : ""}`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
        />
        <VehicleActionBars title={title} price={price} canQuote={canQuote} />

        <nav aria-label="Breadcrumb" className="shell mt-2 sm:mt-3">
          <ol className="flex flex-wrap items-center gap-2 text-xs text-slate">
            <li><Link href={routes.home} className="transition-colors hover:text-charcoal">Home</Link></li>
            <li aria-hidden>/</li>
            <li><Link href={routes.inventory} className="transition-colors hover:text-charcoal">Inventory</Link></li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="max-w-[50vw] truncate font-medium text-charcoal">{title}</li>
          </ol>
        </nav>

        <section id="vehicle-hero" className="shell mt-2 grid gap-8 lg:mt-3 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
          <div className="min-w-0">
            <VehicleGallery
              title={title}
              make={vehicle.make}
              model={vehicle.model}
              vehicleId={vehicle.id}
              photos={photoProps}
              frames={frameProps}
              videoUrl={videoUrl}
            />
          </div>

          <aside className="min-w-0 lg:sticky lg:top-32">
            <div className="flex flex-wrap gap-2">
              <StatusChip status={status === "available" ? "Available" : status === "reserved" ? "Reserved" : "Sold"} />
              {vehicle.export_ready && status !== "sold" && <StatusChip status="Export-ready" />}
              {titleLabel === "Clean title" && <StatusChip status="Clean title" />}
            </div>
            <h1 className="mt-4 font-serif text-[clamp(2rem,3.2vw,3rem)] font-medium leading-[1.02] tracking-tight text-charcoal">
              {title}
            </h1>
            {subtitle && <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate">{subtitle}</p>}
            <div className="mt-5 border-y border-platinum py-4">
              <p className="font-serif text-3xl font-semibold leading-none tabular text-charcoal sm:text-4xl">{price}</p>
              <p className="mt-2 text-xs font-medium text-slate">USD · vehicle only. Shipping quoted separately.</p>
            </div>

            <VehicleActions
              vehicleId={vehicle.id}
              title={title}
              price={price}
              canQuote={canQuote}
              imageId={cover?.id ?? null}
              whatsappUrl={whatsappUrl}
              destinations={destinations}
              destinationRates={destinationRates}
              references={references}
              sourcePath={routes.vehicle(vehicle.slug)}
            />

            <p className="mt-3 text-center text-xs leading-5 text-slate">
              Reference <span className="font-mono font-semibold text-charcoal">{vehicle.stock_number}</span>
              {vehicle.location ? ` · Located in ${vehicle.location}` : ""}
            </p>
          </aside>
        </section>

        <VehicleStatsStrip stats={stats} />

        <VehicleOverview
          title={title}
          paragraphs={[]}
          descriptionHtml={descriptionHtml}
          features={features}
          supportingPhotos={supportingPhotos}
        />

        {(hasFinishes || hasFeatures) && (
          <section aria-label="Vehicle finishes and features" className="shell mt-4 grid gap-8 md:mt-6 lg:grid-cols-12 lg:gap-6">
            {hasFinishes && (
              <VehicleColourFinish
                exterior={vehicle.exterior}
                interior={vehicle.interior}
                className={hasFeatures ? "lg:col-span-4 lg:border-r lg:border-platinum lg:pr-6" : "lg:col-span-12"}
              />
            )}
            {hasFeatures && (
              <VehicleFeatureList
                groups={featureGroups}
                className={hasFinishes ? "lg:col-span-8" : "lg:col-span-12"}
              />
            )}
          </section>
        )}

        <section aria-label="Specifications and shipping" className="shell mt-4 grid gap-8 md:mt-6 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-5">
            <VehicleSpecs vehicle={vehicle} publicDocumentCount={documents.length} />
          </div>
          <aside aria-labelledby="shipping-heading" className="min-w-0 lg:col-span-7 lg:border-l lg:border-platinum lg:pl-8">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-5">
              <div className="min-w-0">
                <p className="eyebrow">Plan your delivery</p>
                <h2 id="shipping-heading" className="mt-2 font-serif text-3xl font-semibold tracking-tight">Shipping &amp; destination</h2>
                <VehicleShippingSelector destinations={destinations} destinationRates={destinationRates} />
              </div>
              <div className="min-w-0">
                <VehicleShippingSteps guideHref={guideHref} />
              </div>
            </div>
          </aside>
        </section>

        <VehicleDocumentsTrust documents={documents} />

        <VehicleFinalCta
          title={title}
          price={price}
          imageId={cover?.id ?? null}
          make={vehicle.make}
          model={vehicle.model}
          status={status}
        />

        <RelatedVehicles vehicles={similar} />
      </main>
    </VehicleDetailsProvider>
  );
}
