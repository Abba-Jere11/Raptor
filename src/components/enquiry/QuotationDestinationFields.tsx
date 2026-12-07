"use client";

import { useEffect, useRef, useState } from "react";
import { Field, Select, TextInput } from "@/components/ui/Field";
import type { FormReferenceValue, PublicDestination, PublicDestinationRate } from "@/lib/db/types";
import { destinationPanelHeadline, destinationPanelState } from "@/lib/destinations";
import { activeReferenceOptions, referenceMatches } from "@/lib/reference-data";

export function QuotationDestinationFields({
  destinations,
  destinationRates,
  references,
  initialDestination,
  invalid,
  compact = false,
}: {
  destinations: PublicDestination[];
  destinationRates: PublicDestinationRate[];
  references: FormReferenceValue[];
  initialDestination?: string;
  invalid: boolean;
  compact?: boolean;
}) {
  const [destination, setDestination] = useState(initialDestination ?? "");
  const [country, setCountry] = useState(() =>
    initialDestination === "other" ? "other" : destinations.find((item) => item.id === initialDestination)?.country ?? "",
  );
  const [countrySearch, setCountrySearch] = useState("");
  const [portSearch, setPortSearch] = useState("");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!invalid) return;
    const name = !country ? "destination_country" : destination === "other" ? "destination_other" : "destination_selection";
    root.current?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  }, [invalid, country, destination]);

  const chosen = destinations.find((item) => item.id === destination);
  const catalogueCountries = activeReferenceOptions(references, "country");
  const selectedCountry = catalogueCountries.find((item) => item.name === country);
  const cataloguePorts = selectedCountry ? activeReferenceOptions(references, "port", selectedCountry.id) : [];
  const selectedPort = cataloguePorts.find((item) => `reference:${item.id}` === destination);
  const countries = [...new Set([...catalogueCountries.map((item) => item.name), ...destinations.map((item) => item.country)])].sort();
  const countryDestinations = destinations.filter((item) => item.country === country);
  const panel = destinationPanelState(chosen?.status, destinationRates.filter((rate) => rate.destination_id === destination));

  return (
    <div ref={root} className={compact ? "grid gap-4 sm:grid-cols-2" : "flex flex-col gap-2"}>
      <Field label="Destination country">
        {(id) => <div className="grid gap-1">
          {!compact && <TextInput type="search" aria-label="Search destination countries" placeholder="Search countries"
            value={countrySearch} onChange={(event) => setCountrySearch(event.target.value)} />}
          <Select id={id} name="destination_country" value={country} onChange={(event) => {
            const next = event.target.value;
            setCountry(next);
            setDestination(next === "other" ? "other" : "");
            setPortSearch("");
          }} aria-invalid={invalid && !country} className={compact ? "h-11" : undefined}>
            <option value="">Choose a country</option>
            {countries.filter((name) => {
              const reference = catalogueCountries.find((item) => item.name === name);
              return name === country || (reference ? referenceMatches(reference, countrySearch) : name.toLocaleLowerCase().includes(countrySearch.trim().toLocaleLowerCase()));
            }).map((name) => <option key={name} value={name}>{name}</option>)}
            <option value="other">Another country</option>
          </Select>
          {compact && <details className="text-xs text-slate">
            <summary className="cursor-pointer">Search countries</summary>
            <TextInput type="search" aria-label="Search destination countries" placeholder="Search countries" className="mt-1 h-10"
              value={countrySearch} onChange={(event) => setCountrySearch(event.target.value)} />
          </details>}
        </div>}
      </Field>
      {(compact || (country && country !== "other")) && (
        <Field label="Destination port">
          {(id) => <div className="grid gap-1">
            {!compact && <TextInput type="search" aria-label="Search destination ports" placeholder="Search ports"
              value={portSearch} onChange={(event) => setPortSearch(event.target.value)} />}
            <Select id={id} name="destination_selection" value={destination} onChange={(event) => setDestination(event.target.value)}
              disabled={compact && (!country || country === "other")} aria-invalid={invalid} className={compact ? "h-11" : undefined}>
              <option value="">Choose a port</option>
              {countryDestinations.filter((item) => item.id === destination || item.port.toLocaleLowerCase().includes(portSearch.trim().toLocaleLowerCase())).map((item) => (
                <option key={item.id} value={item.id}>{item.port}</option>
              ))}
              {cataloguePorts.filter((item) => !countryDestinations.some((existing) => existing.port === item.name)
                && (`reference:${item.id}` === destination || referenceMatches(item, portSearch))).map((item) => (
                <option key={item.id} value={`reference:${item.id}`}>{item.name}</option>
              ))}
              <option value="other">Another port</option>
            </Select>
            {compact && country && country !== "other" && <details className="text-xs text-slate">
              <summary className="cursor-pointer">Search ports</summary>
              <TextInput type="search" aria-label="Search destination ports" placeholder="Search ports" className="mt-1 h-10"
                value={portSearch} onChange={(event) => setPortSearch(event.target.value)} />
            </details>}
          </div>}
        </Field>
      )}
      <input type="hidden" name="destination_id" value={selectedPort ? "other" : destination} />
      {selectedPort && <input type="hidden" name="destination_other" value={selectedPort.name} />}
      {chosen && (
        <p className={compact ? "text-sm text-slate sm:col-span-2" : "text-sm text-slate"} aria-live="polite">
          Shipping to {chosen.port}: <span className="font-semibold text-charcoal">{destinationPanelHeadline(panel)}</span>
          {chosen.status === "not_served" ? ". You can still ask, and we will tell you honestly what is possible." : "."}
        </p>
      )}
      {destination === "other" && (
        <Field label={country && country !== "other" ? "Other destination port" : "Country and port"} className={compact ? "sm:col-span-2" : undefined}>
          {(id) => <TextInput id={id} name="destination_other" placeholder={country && country !== "other" ? "For example: Tema" : "For example: Tema, Ghana"} maxLength={120} aria-invalid={invalid} className={compact ? "h-11" : undefined} />}
        </Field>
      )}
    </div>
  );
}
