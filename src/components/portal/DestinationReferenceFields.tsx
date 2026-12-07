"use client";

import { useState } from "react";
import { Field, Select, TextInput } from "@/components/ui/Field";
import type { FormReferenceValue } from "@/lib/db/types";
import { activeReferenceOptions, referenceMatches } from "@/lib/reference-data";

export function DestinationReferenceFields({
  values,
  initialCountry = "",
  initialPort = "",
  initialCountryManual = false,
  initialPortManual = false,
  inline = false,
}: {
  values: FormReferenceValue[];
  initialCountry?: string;
  initialPort?: string;
  initialCountryManual?: boolean;
  initialPortManual?: boolean;
  inline?: boolean;
}) {
  const other = "__manual__";
  const [country, setCountry] = useState(initialCountry);
  const [port, setPort] = useState(initialPort);
  const [countrySearch, setCountrySearch] = useState("");
  const [portSearch, setPortSearch] = useState("");
  const fitsDestination = (name: string) => Array.from(name.trim()).length >= 2 && Array.from(name.trim()).length <= 80;
  const countries = activeReferenceOptions(values, "country").filter((item) => fitsDestination(item.name));
  const legacyCountry = initialCountry && !countries.some((item) => item.name === initialCountry);
  const countryIsManual = country === other || (country === initialCountry && (initialCountryManual || Boolean(legacyCountry)));
  const selectedCountry = countryIsManual ? undefined : countries.find((item) => item.name === country);
  const ports = selectedCountry
    ? activeReferenceOptions(values, "port", selectedCountry.id).filter((item) => fitsDestination(item.name))
    : [];
  const legacyPort = initialPort && country === initialCountry && !ports.some((item) => item.name === initialPort);
  const matchingCountries = countries.filter((item) => !(initialCountryManual && item.name === initialCountry) && (item.name === country || referenceMatches(item, countrySearch)));
  const matchingPorts = ports.filter((item) => item.name === port || referenceMatches(item, portSearch));

  const countryControl = (id?: string) => (
    <div className="grid gap-1">
      <TextInput type="search" aria-label="Search countries" placeholder="Search countries" value={countrySearch} onChange={(event) => setCountrySearch(event.target.value)} />
      <Select id={id} name={country === other ? undefined : "country"} aria-label={inline ? "Country" : undefined} value={country} required onChange={(event) => {
        const next = event.target.value;
        setCountry(next);
        setPort(next === other ? other : next === initialCountry ? initialPort : "");
        setPortSearch("");
      }}>
        <option value="">Choose a country</option>
        {(legacyCountry || initialCountryManual) && <option value={initialCountry}>{initialCountry} (existing manual value)</option>}
        {matchingCountries.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
        <option value={other}>Other - enter manually</option>
      </Select>
      {country === other && <TextInput name="country" aria-label="Other country" maxLength={80} required />}
      <input type="hidden" name="country_manual" value={countryIsManual ? "1" : "0"} />
    </div>
  );
  const portControl = (id?: string) => (
    <div className="grid gap-1">
      <TextInput type="search" aria-label="Search ports" placeholder="Search ports" value={portSearch} disabled={!country} onChange={(event) => setPortSearch(event.target.value)} />
      <Select id={id} name={port === other ? undefined : "port"} aria-label={inline ? "Port" : undefined} value={port} required disabled={!country || country === other} onChange={(event) => setPort(event.target.value)}>
        <option value="">Choose a port</option>
        {legacyPort && <option value={initialPort}>{initialPort} (existing)</option>}
        {matchingPorts.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
        <option value={other}>Other - enter manually</option>
      </Select>
      {port === other && <TextInput name="port" aria-label="Other port" maxLength={80} required />}
      <input type="hidden" name="port_manual" value={port === other || (country === initialCountry && port === initialPort && (initialPortManual || Boolean(legacyPort))) ? "1" : "0"} />
    </div>
  );

  return inline ? <>{countryControl()}{portControl()}</> : (
    <>
      <Field label="Country">{countryControl}</Field>
      <Field label="Port">{portControl}</Field>
    </>
  );
}
