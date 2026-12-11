import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PillButton } from "@/components/ui/Button";
import { InventoryControls } from "@/components/inventory/InventoryControls";
import { SavedList } from "@/components/inventory/SavedList";
import { VehicleCard } from "@/components/inventory/VehicleCard";
import { clearedPath, filterChips, hasInventoryFilters, inventoryPath, MAX_LIMIT, PAGE_SIZE, parseInventorySearch, withoutChip } from "@/lib/inventory";
import { loadFilterOptions, loadInventory } from "@/lib/public-catalog";
import { routes } from "@/lib/routes";
import { PUBLIC_ROBOTS } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Luxury & Premium Vehicle Inventory | Raptors Auto Group" },
  description: "Browse luxury and premium vehicles available from Raptors Auto Group. View specifications, pricing and vehicle details, or request a quotation.",
  alternates: { canonical: "https://raptorsag.com/inventory" },
  robots: PUBLIC_ROBOTS,
  openGraph: { title: "Luxury & Premium Vehicle Inventory | Raptors Auto Group", description: "Browse luxury and premium vehicles available from Raptors Auto Group.", url: "https://raptorsag.com/inventory", type: "website", images: ["/opengraph-image.png"] },
  twitter: { card: "summary_large_image", title: "Luxury & Premium Vehicle Inventory | Raptors Auto Group", images: ["/opengraph-image.png"] },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function InventoryPage({ searchParams }: Props) {
  const filters = parseInventorySearch(await searchParams);
  const [options, result] = await Promise.all([
    loadFilterOptions(),
    filters.saved ? Promise.resolve(null) : loadInventory(filters),
  ]);
  const nextLimit = Math.min(MAX_LIMIT, filters.limit + PAGE_SIZE);
  const more = result ? result.count > result.vehicles.length && nextLimit > filters.limit : false;
  const chips = filterChips(filters);
  const lastChip = chips.at(-1);

  return (
    <main>
      <section className="relative isolate overflow-hidden bg-charcoal text-white">
        <Image src="/home/mnbv.jpg" alt="" fill preload sizes="100vw" className="object-cover object-[62%_center]" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-black/10" />
        <div className="shell relative flex min-h-[260px] flex-col justify-center py-10 md:min-h-[320px]">
          <span aria-hidden className="mb-5 h-0.5 w-12 bg-crimson" />
          <h1 className="max-w-[9ch] font-serif text-4xl leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">Explore the collection.</h1>
          <p className="mt-4 text-sm text-white/90 sm:text-base">Find a vehicle that fits your preferences.</p>
        </div>
        <nav aria-label="Breadcrumb" className="relative bg-black/55">
          <div className="shell flex items-center gap-2 py-3 text-xs text-white/85">
            <Link href={routes.home} className="hover:underline">Home</Link>
            <span aria-hidden>/</span>
            <span aria-current="page">Collection</span>
          </div>
        </nav>
      </section>

      <InventoryControls filters={filters} options={options}>
        <div className="pb-12 pt-5 md:pb-16">
          {filters.saved ? (
            <SavedList filters={filters} />
          ) : result && result.vehicles.length > 0 ? (
            <>
              <p className="text-sm text-slate" aria-live="polite">
                Showing <span className="tabular">{result.vehicles.length}</span> of <span className="tabular">{result.count}</span>
                {result.count === 1 ? " vehicle" : " vehicles"}
              </p>
              <ul data-inventory-grid className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {result.vehicles.map((vehicle, index) => (
                  <li key={vehicle.id} data-reveal={index >= 6 ? "" : undefined}>
                    <VehicleCard vehicle={vehicle} inventory />
                  </li>
                ))}
              </ul>
              {more && (
                <div className="mt-16 flex flex-col items-center gap-3">
                  <PillButton href={inventoryPath({ ...filters, limit: nextLimit })} variant="secondary" arrow={false}>
                    Load more
                  </PillButton>
                  <p className="text-sm text-slate tabular">{result.count - result.vehicles.length} more to see</p>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center rounded-card bg-platinum px-6 py-20 text-center md:py-28">
              <h2 className="display-md">{hasInventoryFilters(filters) ? "Nothing matches these filters." : "No vehicles are published yet."}</h2>
              {hasInventoryFilters(filters) ? (
                <>
                  <p className="mt-3 max-w-md text-charcoal">Try removing a filter or widening a range. Everything else stays as you set it.</p>
                  <div className="mt-8 flex flex-wrap justify-center gap-3">
                    {lastChip && chips.length > 1 && (
                      <PillButton href={withoutChip(filters, lastChip)} variant="secondary" arrow={false}>
                        Remove {lastChip.label}
                      </PillButton>
                    )}
                    <PillButton href={clearedPath(filters)} variant="dark" arrow={false}>
                      Clear all filters
                    </PillButton>
                  </div>
                </>
              ) : (
                <p className="mt-3 max-w-md text-charcoal">New vehicles appear here as soon as they are approved.</p>
              )}
            </div>
          )}

        </div>
      </InventoryControls>
      <section aria-labelledby="inventory-sourcing-heading" className="relative isolate overflow-hidden bg-platinum">
        <Image src="/home/nb.jpg" alt="" fill sizes="100vw" className="object-cover object-[65%_center]" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-white via-white/95 to-white/10" />
        <div className="shell relative py-9 md:py-12">
          <div className="max-w-xl">
            <h2 id="inventory-sourcing-heading" className="font-serif text-3xl tracking-tight md:text-4xl">Not seeing what you need?</h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-charcoal">Tell us what you have in mind. Our team can help source a vehicle even if it is not currently in our collection.</p>
            <PillButton href={`${routes.home}#sourcing`} variant="primary" size="sm" className="mt-4 rounded-sm">Request a Vehicle</PillButton>
          </div>
        </div>
      </section>
    </main>
  );
}
