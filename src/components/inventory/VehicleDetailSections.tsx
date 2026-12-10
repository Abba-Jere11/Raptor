import Link from "next/link";
import { CheckIcon, LockIcon } from "@/components/ui/icons";
import { VehiclePhoto } from "@/components/inventory/VehiclePhoto";
import { VehicleCard } from "@/components/inventory/VehicleCard";
import { VehicleDetailsButton, VehicleQuoteButton } from "@/components/inventory/VehicleDetailInteractions";
import type { PublicMedia } from "@/lib/db/types";
import { colourSwatch, vehiclePhotoAlt, type VehicleStat } from "@/lib/vehicle-details";
import { mediaFileUrl } from "@/lib/media/files";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/cn";

type SupportingPhoto = Pick<PublicMedia, "id" | "alt_text" | "flaw_label">;

export function VehicleStatsStrip({
  stats,
}: {
  stats: VehicleStat[];
}) {
  if (stats.length === 0) return null;
  return (
    <section aria-label="Vehicle highlights" className="shell mt-4 md:mt-5">
      <ul className="grid grid-cols-2 border-y border-platinum bg-platinum/45 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((stat, index) => (
          <li
            key={stat.key}
            className={cn(
              "flex min-h-[84px] items-center gap-3 px-3 py-3 sm:px-4",
              index % 2 === 0 && "border-r border-platinum",
              index < stats.length - 2 && "border-b border-platinum sm:border-b-0",
              index % 3 !== 2 && "sm:border-r",
              "lg:border-b-0 lg:border-r",
              index === stats.length - 1 && "lg:border-r-0",
            )}
          >
            <StatIcon name={stat.key} />
            <div className="min-w-0">
              <p className="line-clamp-2 break-words font-serif text-lg font-semibold leading-tight tabular text-charcoal sm:text-xl">{stat.value}</p>
              <p className="mt-1 line-clamp-2 text-[0.62rem] font-semibold uppercase tracking-[0.1em] text-slate">{stat.label}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatIcon({ name }: { name: VehicleStat["key"] }) {
  const paths: Record<VehicleStat["key"], React.ReactNode> = {
    mileage: <><path d="M3 13a5 5 0 1110 0" /><path d="M8 10l2 2M2 14h12" /></>,
    engine: <><path d="M3 6h7l2 2h2v5H4l-2-2V8h2z" /><path d="M6 6V4h3v2M14 9h2v3h-2" /></>,
    power: <path d="M9 1 4 9h4l-1 6 5-8H8z" />,
    transmission: <><path d="M3 3v10M8 3v10M13 3v10M3 8h10" /><circle cx="3" cy="3" r="1.2" /><circle cx="8" cy="3" r="1.2" /><circle cx="13" cy="3" r="1.2" /></>,
    drivetrain: <><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5v3M8 10.5v3M2.5 8h3M10.5 8h3M4.1 4.1l2.1 2.1m3.6 3.6 2.1 2.1m0-7.8-2.1 2.1m-3.6 3.6-2.1 2.1" /></>,
    year: <><rect x="2.5" y="3.5" width="11" height="10" rx="1" /><path d="M5 2v3M11 2v3M2.5 6.5h11" /></>,
  };
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-6 w-6 shrink-0 text-charcoal" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

export function VehicleOverview({
  title,
  paragraphs,
  descriptionHtml = "",
  features,
  supportingPhotos,
}: {
  title: string;
  paragraphs: string[];
  descriptionHtml?: string;
  features: string[];
  supportingPhotos: SupportingPhoto[];
}) {
  if (!descriptionHtml && paragraphs.length === 0 && features.length === 0 && supportingPhotos.length === 0) return null;
  const highlights = features.slice(0, 5);
  return (
    <section aria-labelledby="overview-heading" className="shell mt-2">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-5">
        <div className={cn("lg:col-span-4", highlights.length === 0 && supportingPhotos.length === 0 && "lg:col-span-7")}>
          <p className="eyebrow">The vehicle</p>
          <h2 id="overview-heading" className="mt-3 max-w-[16ch] font-serif text-4xl font-medium leading-[1.03] tracking-tight">
            The character behind the drive.
          </h2>
          <span aria-hidden className="mt-4 block h-0.5 w-10 bg-crimson" />
          {descriptionHtml ? (
            <div className="vehicle-description mt-4 max-w-prose space-y-3 text-sm leading-5 text-charcoal [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
          ) : paragraphs.length > 0 && (
            <div className="mt-4 max-w-prose space-y-3 text-sm leading-5 text-charcoal">
              {paragraphs.map((paragraph, index) => <p key={`${index}-${paragraph.slice(0, 24)}`}>{paragraph}</p>)}
            </div>
          )}
        </div>

        {highlights.length > 0 && (
          <aside aria-labelledby="highlights-heading" className="border border-platinum bg-platinum/35 p-4 lg:col-span-3 lg:mt-1">
            <h3 id="highlights-heading" className="font-serif text-xl font-semibold">Highlights</h3>
            <ul className="mt-3 space-y-2">
              {highlights.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-xs leading-4 text-charcoal">
                  <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-crimson" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </aside>
        )}

        {supportingPhotos.length > 0 && (
          <div className={cn("grid gap-3 sm:grid-cols-2 lg:col-span-5", highlights.length === 0 && "lg:col-span-5")}>
            {supportingPhotos.map((photo, index) => (
              <div key={photo.id} className={cn("relative overflow-hidden bg-platinum", supportingPhotos.length === 1 ? "aspect-[4/3]" : "aspect-[4/5] sm:aspect-[4/3]")}>
                <VehiclePhoto
                  mediaId={photo.id}
                  make=""
                  model=""
                  alt={vehiclePhotoAlt(title, photo.alt_text, index, photo.flaw_label)}
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 45vw, 90vw"
                  className="h-full w-full"
                  zoom
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function VehicleColourFinish({
  exterior,
  interior,
  className,
}: {
  exterior: string | null;
  interior: string | null;
  className?: string;
}) {
  const colours = [
    { label: "Exterior", name: exterior?.trim() },
    { label: "Interior", name: interior?.trim() },
  ].filter((colour): colour is { label: string; name: string } => Boolean(colour.name));
  if (colours.length === 0) return null;

  return (
    <section aria-labelledby="colour-heading" className={cn("min-w-0", className)}>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-platinum pb-3">
        <div>
          <p className="eyebrow">Finishes</p>
          <h2 id="colour-heading" className="mt-2 font-serif text-2xl font-semibold">Colour &amp; finish</h2>
        </div>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-4">
        {colours.map((colour) => (
          <li key={colour.label} className="flex items-center gap-3">
            <span
              aria-hidden
              className="h-9 w-9 shrink-0 rounded-full border border-silver"
              style={{ backgroundColor: colourSwatch(colour.name) }}
            />
            <span>
              <span className="block text-sm font-semibold text-charcoal">{colour.name}</span>
              <span className="mt-0.5 block text-xs text-slate">{colour.label}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function VehicleDocumentsTrust({ documents }: { documents: PublicMedia[] }) {
  return (
    <section aria-labelledby="documents-heading" className="shell mt-4 md:mt-6">
      <div className="grid gap-6 border-y border-platinum py-4 lg:grid-cols-12 lg:gap-8 lg:py-5">
        <div className="lg:col-span-7">
          <p className="eyebrow">Transparency</p>
          <h2 id="documents-heading" className="mt-2 font-serif text-3xl font-semibold tracking-tight">Documents &amp; trust</h2>
          {documents.length > 0 ? (
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {documents.map((document) => {
                const title = document.document_kind === "inspection" ? "Inspection report" : "Vehicle history";
                return (
                  <li key={document.id}>
                    <a
                      href={mediaFileUrl(document.id, "file")}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex min-h-20 items-center justify-between gap-4 border border-platinum px-4 py-3 transition-colors hover:border-charcoal"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <DocumentIcon />
                        <span className="min-w-0">
                          <span className="block font-serif text-base font-semibold text-charcoal">{title}</span>
                          <span className="mt-0.5 block text-xs text-slate">Public document</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-charcoal underline-offset-4 group-hover:underline">Open</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-4 max-w-xl text-sm leading-6 text-slate">There are no public vehicle documents for this listing.</p>
          )}
        </div>
        <aside className="lg:col-span-5 lg:border-l lg:border-platinum lg:pl-8">
          <p className="eyebrow">Buying with confidence</p>
          <ul className="mt-4 divide-y divide-platinum border-y border-platinum">
            {[
              "Vehicle price and shipping are quoted separately.",
              "Shipping arrangements are confirmed in the quotation.",
              "Payment is arranged by international bank wire.",
              "Private title documents are not published.",
            ].map((text) => (
              <li key={text} className="flex items-start gap-2.5 py-2.5 text-sm leading-5 text-charcoal">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
          {documents.length > 0 && (
            <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0" />
              Private title documents remain restricted.
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}

function DocumentIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className="h-6 w-6 shrink-0 text-charcoal" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 2.5h6l4 4v11H5z" />
      <path d="M11 2.5v4h4M7.5 10h5M7.5 13h5" />
    </svg>
  );
}

const BUYING_STEPS = [
  { number: "01", title: "Quote", detail: "Request pricing for the vehicle and destination." },
  { number: "02", title: "Wire", detail: "Pay by international bank transfer." },
  { number: "03", title: "Port", detail: "Shipping arranged for your selected port." },
  { number: "04", title: "Delivery", detail: "Receive progress updates." },
];

export function VehicleShippingSteps({ guideHref }: { guideHref?: string }) {
  return (
    <div className="mt-6 border-t border-platinum pt-5 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
      <div className="flex items-end justify-between gap-4">
        <h3 className="font-serif text-xl font-semibold">How buying works</h3>
        {guideHref && <Link href={guideHref} className="shrink-0 text-xs font-semibold text-crimson underline-offset-4 hover:underline">Buying guide</Link>}
      </div>
      <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BUYING_STEPS.map((step, index) => (
          <li key={step.number} className="relative min-w-0 border-t border-silver pt-3">
            <span className="font-mono text-xs font-medium text-crimson">{step.number}</span>
            <h4 className="mt-2 text-xs font-semibold text-charcoal">{step.title}</h4>
            <p className="mt-1 text-[0.65rem] leading-3.5 text-slate">{step.detail}</p>
            {index < BUYING_STEPS.length - 1 && <span aria-hidden className="absolute -right-2 top-[-3px] hidden h-1.5 w-1.5 rounded-full bg-silver sm:block" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function VehicleFinalCta({
  title,
  price,
  imageId,
  make,
  model,
  status,
}: {
  title: string;
  price: string;
  imageId: string | null;
  make: string;
  model: string;
  status: "available" | "reserved" | "sold";
}) {
  return (
    <section className="shell mt-4 md:mt-6">
      <div className="relative isolate overflow-hidden bg-charcoal text-white">
        {imageId && (
          <VehiclePhoto
            mediaId={imageId}
            make={make}
            model={model}
            alt=""
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="absolute inset-0 -z-20 h-full w-full opacity-20"
            placeholderSize="sm"
          />
        )}
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-charcoal via-charcoal/95 to-charcoal/65" />
        <div className="relative flex flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between md:px-10 md:py-10">
          <div className="min-w-0">
            <p className="eyebrow text-white/65">Raptors Auto Group</p>
            <h2 className="mt-2 max-w-3xl font-serif text-3xl font-semibold leading-tight tracking-tight md:text-4xl">{title}</h2>
            <p className="mt-2 font-serif text-lg tabular text-white/85">
              {status === "sold" ? "Sold" : `${price} USD`}
              <span className="mx-2 text-white/45">·</span>
              <span className="font-sans text-sm">Shipping confirmed in your quotation</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            {status === "available" ? (
              <VehicleQuoteButton className="min-w-40" />
            ) : status === "reserved" ? (
              <VehicleDetailsButton className="min-w-40" />
            ) : (
              <Link href={routes.inventory} className="inline-flex h-11 items-center justify-center bg-white px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-platinum">
                View available vehicles
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function RelatedVehicles({ vehicles }: { vehicles: import("@/lib/public-catalog").CatalogVehicle[] }) {
  if (vehicles.length === 0) return null;
  return (
    <section aria-labelledby="similar-heading" className="shell mt-4 md:mt-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Continue exploring</p>
          <h2 id="similar-heading" className="mt-2 font-serif text-3xl font-semibold tracking-tight md:text-4xl">You may also like</h2>
        </div>
        <Link href={routes.inventory} className="text-sm font-semibold text-crimson underline-offset-4 hover:underline">View all inventory</Link>
      </div>
      <ul className="mt-5 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3 sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-4">
        {vehicles.map((vehicle) => (
          <li key={vehicle.id} className="w-[min(78vw,320px)] shrink-0 snap-start sm:w-auto">
            <VehicleCard vehicle={vehicle} headingLevel={3} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 78vw" ratio="aspect-[4/3]" />
          </li>
        ))}
      </ul>
    </section>
  );
}
