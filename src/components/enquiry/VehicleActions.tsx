"use client";

import { FavouriteButton } from "@/components/inventory/FavouriteButton";
import { useVehicleDetailsState } from "@/components/inventory/VehicleDetailsState";
import { VehiclePhoto } from "@/components/inventory/VehiclePhoto";
import { EnquiryForm } from "@/components/enquiry/EnquiryForm";
import { PillButton } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { WhatsAppIcon } from "@/components/ui/icons";
import type { FormReferenceValue, PublicDestination, PublicDestinationRate } from "@/lib/db/types";

export function VehicleActions({
  vehicleId,
  title,
  price,
  canQuote,
  imageId,
  whatsappUrl,
  destinations,
  destinationRates = [],
  references,
  sourcePath,
}: {
  vehicleId: string;
  title: string;
  price: string;
  canQuote: boolean;
  imageId: string | null;
  whatsappUrl: string | null;
  destinations: PublicDestination[];
  destinationRates?: PublicDestinationRate[];
  references: FormReferenceValue[];
  sourcePath: string;
}) {
  const { destinationId, quoteOpen, setQuoteOpen, detailsOpen, setDetailsOpen } = useVehicleDetailsState();

  return (
    <>
      <div className="mt-5 flex flex-col gap-2">
        {canQuote ? (
          <PillButton variant="primary" size="md" arrow={false} className="w-full justify-center" onClick={() => setQuoteOpen(true)}>
            Get a Quote
          </PillButton>
        ) : null}
        <PillButton variant="outline" size="sm" arrow={false} className="w-full justify-center" onClick={() => setDetailsOpen(true)}>
          Send Me the Details
        </PillButton>
      </div>

      <div className={whatsappUrl ? "mt-3 flex items-center justify-center divide-x divide-platinum border-t border-platinum pt-2" : "mt-2 flex justify-center"}>
        <FavouriteButton id={vehicleId} title={title} className="h-8 w-8 shadow-none" />
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center gap-2 px-3 text-xs font-medium text-charcoal transition-colors hover:text-crimson"
          >
            <WhatsAppIcon className="h-4 w-4" />
            Chat on WhatsApp
          </a>
        )}
      </div>

      <Drawer open={quoteOpen} onClose={() => setQuoteOpen(false)} title="Get a Quote">
        <VehicleModalSummary imageId={imageId} title={title} price={price} />
        <p className="mb-6 text-sm leading-6 text-slate">
          Request a quotation for this vehicle and your destination. Nothing is committed by sending a request.
        </p>
        {quoteOpen && (
          <EnquiryForm
            kind="quote_request"
            vehicleId={vehicleId}
            destinations={destinations}
            destinationRates={destinationRates}
            references={references}
            sourcePath={sourcePath}
            initialDestination={destinationId || undefined}
          />
        )}
      </Drawer>
      <Drawer open={detailsOpen} onClose={() => setDetailsOpen(false)} title="Send Me the Details">
        <VehicleModalSummary imageId={imageId} title={title} price={price} />
        <p className="mb-6 text-sm leading-6 text-slate">We will email the details for this vehicle. No pressure and no deadline.</p>
        {detailsOpen && <EnquiryForm kind="information" vehicleId={vehicleId} sourcePath={sourcePath} />}
      </Drawer>
    </>
  );
}

function VehicleModalSummary({ imageId, title, price }: { imageId: string | null; title: string; price: string }) {
  return (
    <div className="mb-6 flex items-center gap-4 border-b border-platinum pb-5">
      {imageId && (
        <VehiclePhoto
          mediaId={imageId}
          make=""
          model=""
          alt={`${title} vehicle photograph`}
          sizes="112px"
          className="aspect-[4/3] w-28 shrink-0 rounded-lg bg-platinum"
          placeholderSize="sm"
        />
      )}
      <div className="min-w-0">
        <p className="font-serif text-lg font-semibold leading-tight text-charcoal">{title}</p>
        <p className="mt-1 font-serif text-base font-semibold tabular text-charcoal">{price} <span className="font-sans text-xs font-medium text-slate">USD</span></p>
      </div>
    </div>
  );
}
