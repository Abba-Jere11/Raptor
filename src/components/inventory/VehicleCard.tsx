import Link from "next/link";
import { StatusChip } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import type { CatalogVehicle } from "@/lib/public-catalog";
import { routes } from "@/lib/routes";
import { vehicleTitle } from "@/lib/inventory";
import { formatVehicleMileage } from "@/lib/vehicle-details";
import { FavouriteButton } from "./FavouriteButton";
import { VehiclePhoto } from "./VehiclePhoto";

const GRID_SIZES = "(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw";

export function VehicleCard({
  vehicle,
  headingLevel = 2,
  sizes = GRID_SIZES,
  ratio = "aspect-[4/3]",
  size = "md",
  showAvailable = false,
  showViewAction = false,
  inventory = false,
}: {
  vehicle: CatalogVehicle;
  headingLevel?: 2 | 3;
  sizes?: string;
  ratio?: string;
  size?: "md" | "lg";
  showAvailable?: boolean;
  showViewAction?: boolean;
  inventory?: boolean;
}) {
  const title = vehicleTitle(vehicle);
  const sold = vehicle.status === "sold";
  const Heading = headingLevel === 3 ? "h3" : "h2";
  if (inventory) {
    return (
      <article data-inventory-card className="group relative h-full overflow-hidden rounded-sm border border-platinum bg-white">
        <Link href={routes.vehicle(vehicle.slug)} data-inventory-card-link className="block h-full focus-visible:outline-offset-[-3px]">
          <div data-inventory-card-photo className="relative">
            <VehiclePhoto
              mediaId={vehicle.coverId}
              make={vehicle.make}
              model={vehicle.model}
              alt={`${title}${vehicle.exterior ? `, ${vehicle.exterior}` : ""}`}
              sizes={sizes}
              zoom
              className="aspect-[2/1] bg-platinum"
            />
            <div className="absolute left-2 top-2 flex gap-1">
              {vehicle.status === "reserved" && <StatusChip status="Reserved" />}
              {sold && <StatusChip status="Sold" />}
              {vehicle.export_ready && !sold && <StatusChip status="Export-ready" />}
            </div>
          </div>
          <div data-inventory-card-content className="p-3">
            <Heading className="font-serif text-base font-semibold leading-snug tracking-tight">{title}</Heading>
            <p className="mt-2 text-sm font-semibold tabular">
              {sold ? "Sold" : <>{formatMoney({ cents: vehicle.price_cents, currency: vehicle.currency })} <span className="text-xs">{vehicle.currency}</span></>}
              <span className="ml-2 border-l border-silver pl-2 text-xs font-normal text-slate">{formatVehicleMileage(vehicle.mileage, vehicle.mileage_unit)}</span>
            </p>
            {vehicle.location && <p className="mt-1 text-xs text-slate">{vehicle.location}</p>}
            <p className="mt-3 text-sm font-semibold text-crimson underline-offset-4 group-hover:underline">View vehicle <span aria-hidden>→</span></p>
          </div>
        </Link>
        <FavouriteButton id={vehicle.id} title={title} className="absolute right-2 top-2 z-10 h-9 w-9" />
      </article>
    );
  }
  return (
    <article className="group relative">
      <Link href={routes.vehicle(vehicle.slug)} className="block rounded-panel focus-visible:outline-offset-4">
        <div className="relative">
          <VehiclePhoto
            mediaId={vehicle.coverId}
            make={vehicle.make}
            model={vehicle.model}
            alt={`${title}${vehicle.exterior ? `, ${vehicle.exterior}` : ""}`}
            sizes={sizes}
            zoom
            placeholderSize={size === "lg" ? "lg" : "md"}
            className={cn("rounded-panel", ratio)}
          />
          <div className="absolute left-3 top-3 flex gap-1.5">
            {showAvailable && vehicle.status === "available" && <StatusChip status="Available" />}
            {vehicle.status === "reserved" && <StatusChip status="Reserved" />}
            {sold && <StatusChip status="Sold" />}
            {vehicle.export_ready && !sold && <StatusChip status="Export-ready" />}
          </div>
          <span
            aria-hidden
            className="absolute bottom-3 left-3 inline-flex h-8 items-center rounded-full bg-white px-3.5 font-display text-xs font-semibold text-charcoal opacity-0 shadow-soft transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
          >
            View vehicle
          </span>
        </div>
        <div className="mt-4 flex items-baseline justify-between gap-4">
          <Heading className={cn("min-w-0 font-display font-semibold tracking-tight", size === "lg" ? "text-2xl md:text-[1.75rem]" : "text-lg")}>
            {title}
          </Heading>
          <p className={cn("shrink-0 font-display font-semibold tabular", size === "lg" ? "text-xl" : "text-base")}>
            {sold ? (
              "Sold"
            ) : (
              <>
                {formatMoney({ cents: vehicle.price_cents, currency: "USD" })} <span className="text-xs font-medium text-slate">USD</span>
              </>
            )}
          </p>
        </div>
        <p className="mt-1 text-sm text-slate tabular">
          {formatVehicleMileage(vehicle.mileage, vehicle.mileage_unit)}
          {vehicle.location ? ` · ${vehicle.location}` : ""}
        </p>
        {showViewAction && <p className="mt-3 text-sm font-semibold text-crimson underline-offset-4 group-hover:underline">View vehicle</p>}
      </Link>
      <FavouriteButton id={vehicle.id} title={title} className="absolute right-3 top-3 z-10 h-9 w-9" />
    </article>
  );
}

/** Outlines that hold the grid's place while a new set loads. */
export function VehicleCardSkeleton() {
  return (
    <div aria-hidden>
      <div className="aspect-[4/3] rounded-panel ring-1 ring-inset ring-platinum" />
      <div className="mt-4 h-5 w-2/3 rounded-full bg-platinum" />
      <div className="mt-2 h-4 w-1/3 rounded-full bg-platinum" />
    </div>
  );
}
