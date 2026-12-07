"use client";

import { useEffect, useState } from "react";
import { PillButton } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { useVehicleDetailsState } from "@/components/inventory/VehicleDetailsState";
import type { PublicDestination, PublicDestinationRate } from "@/lib/db/types";
import { destinationPanelDetail, destinationPanelHeadline, destinationPanelState, rateTransitLabel } from "@/lib/destinations";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";

export function VehicleShippingSelector({
  destinations,
  destinationRates,
}: {
  destinations: PublicDestination[];
  destinationRates: PublicDestinationRate[];
}) {
  const { destinationId, setDestinationId } = useVehicleDetailsState();
  const [country, setCountry] = useState("");
  const countries = [...new Set(destinations.map((destination) => destination.country))].sort();
  const ports = destinations.filter((destination) => destination.country === country);
  const chosen = destinations.find((destination) => destination.id === destinationId);
  const rates = destinationRates.filter((rate) => rate.destination_id === destinationId);
  const shipping = destinationPanelState(chosen?.status, rates);

  if (destinations.length === 0) {
    return <p className="mt-4 max-w-md text-sm leading-6 text-slate">Ask for a quotation and we will confirm whether shipping can be arranged for your destination.</p>;
  }

  return (
    <div className="mt-5">
      <p className="text-sm font-semibold text-charcoal">Select your destination</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Select
          aria-label="Country"
          value={country}
          onChange={(event) => {
            setCountry(event.target.value);
            setDestinationId("");
          }}
        >
          <option value="">Country</option>
          {countries.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </Select>
        <Select
          aria-label="Port"
          value={destinationId}
          onChange={(event) => setDestinationId(event.target.value)}
          disabled={!country}
        >
          <option value="">Port</option>
          {ports.map((destination) => (
            <option key={destination.id} value={destination.id}>{destination.port}</option>
          ))}
        </Select>
      </div>
      <div aria-live="polite" className="mt-3 flex items-start gap-2.5 border border-platinum bg-platinum/50 px-3.5 py-3">
        <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-slate">
          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="8" cy="8" r="6" />
            <path d="M8 7v4M8 4.8h.01" strokeLinecap="round" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-charcoal">{chosen ? destinationPanelHeadline(shipping) : "Rate on request"}</p>
          <p className="mt-0.5 text-xs leading-5 text-slate">
            {chosen ? destinationPanelDetail(shipping) : "We confirm shipping in your quotation. Import duties and taxes are not included."}
          </p>
          {shipping.kind === "estimate" && shipping.rates.length > 1 && (
            <ul className="mt-2 space-y-1 text-xs text-slate">
              {shipping.rates.map((rate) => (
                <li key={rate.id}>
                  {rate.method}: {formatMoney({ cents: rate.low_cents, currency: "USD" })} – {formatMoney({ cents: rate.high_cents, currency: "USD" })}
                  {rateTransitLabel(rate) ? ` · ${rateTransitLabel(rate)}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export function VehicleActionBars({
  title,
  price,
  canQuote,
}: {
  title: string;
  price: string;
  canQuote: boolean;
}) {
  const { setQuoteOpen } = useVehicleDetailsState();
  const [pastHero, setPastHero] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("vehicle-hero");
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setPastHero(!entry.isIntersecting),
      { rootMargin: "-72px 0px 0px 0px", threshold: 0 },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  if (!canQuote) return null;

  return (
    <>
      <div
        aria-hidden={!pastHero}
        className={cn(
          "fixed inset-x-0 top-[72px] z-30 hidden border-b border-platinum bg-white/95 backdrop-blur transition duration-200 lg:block",
          pastHero ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0",
        )}
      >
        <div className="shell flex h-16 items-center justify-between gap-6">
          <p className="min-w-0 truncate font-serif text-lg font-semibold text-charcoal">{title}</p>
          <div className="flex shrink-0 items-center gap-6">
            <p className="font-serif text-xl font-semibold tabular text-charcoal">{price} <span className="font-sans text-xs font-medium text-slate">USD</span></p>
            <PillButton variant="primary" size="sm" arrow={false} disabled={!pastHero} onClick={() => setQuoteOpen(true)}>
              Get a Quote
            </PillButton>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-platinum bg-white/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        <div className="shell flex items-center justify-between gap-3 pt-3">
          <div className="min-w-0">
            <p className="font-serif text-lg font-semibold leading-5 tabular text-charcoal">{price}</p>
            <p className="mt-0.5 text-[0.65rem] font-semibold tracking-[0.12em] text-slate">USD · VEHICLE ONLY</p>
          </div>
          <PillButton variant="primary" size="md" arrow={false} className="shrink-0" onClick={() => setQuoteOpen(true)}>
            Get a Quote
          </PillButton>
        </div>
      </div>
    </>
  );
}

export function VehicleQuoteButton({
  children = "Get a Quote",
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  const { setQuoteOpen } = useVehicleDetailsState();
  return (
    <PillButton variant="primary" size="md" arrow={false} className={className} onClick={() => setQuoteOpen(true)}>
      {children}
    </PillButton>
  );
}

export function VehicleDetailsButton({
  children = "Send Me the Details",
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  const { setDetailsOpen } = useVehicleDetailsState();
  return (
    <PillButton variant="outline" size="md" arrow={false} className={className} onClick={() => setDetailsOpen(true)}>
      {children}
    </PillButton>
  );
}
