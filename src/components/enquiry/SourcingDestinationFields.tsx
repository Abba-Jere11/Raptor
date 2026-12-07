"use client";

import { useState } from "react";
import { Field, Select, TextInput } from "@/components/ui/Field";
import type { FormReferenceValue } from "@/lib/db/types";
import { activeReferenceOptions, referenceMatches } from "@/lib/reference-data";

export function SourcingDestinationFields({ references }: { references: FormReferenceValue[] }) {
  const [countryId, setCountryId] = useState("");
  const [portId, setPortId] = useState("");
  const [countrySearch, setCountrySearch] = useState("");
  const [portSearch, setPortSearch] = useState("");
  const countries = activeReferenceOptions(references, "country");
  const country = countries.find((item) => item.id === countryId);
  const ports = country ? activeReferenceOptions(references, "port", country.id) : [];
  const port = ports.find((item) => item.id === portId);

  return (
    <>
      <Field label="Country" className="min-w-0">
        {(id) => <div className="grid gap-1">
          <Select id={id} name="sourcing_country_id" className="h-11" value={countryId} onChange={(event) => {
            setCountryId(event.target.value);
            setPortId("");
            setPortSearch("");
          }}>
            <option value="">Select a country</option>
            {countries.filter((item) => item.id === countryId || referenceMatches(item, countrySearch))
              .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            <option value="other">Another country</option>
          </Select>
          <details className="text-xs text-slate">
            <summary className="cursor-pointer">Search countries</summary>
            <TextInput type="search" aria-label="Search destination countries" placeholder="Search countries" className="mt-1 h-11"
              value={countrySearch} onChange={(event) => setCountrySearch(event.target.value)} />
          </details>
        </div>}
      </Field>
      {country && <input type="hidden" name="sourcing_country" value={country.name} />}
      {countryId === "other" && <Field label="Other destination country" className="min-w-0">
        {(id) => <TextInput id={id} name="sourcing_country" className="h-11" maxLength={120} required />}
      </Field>}
      <Field label="Port" className="min-w-0">
        {(id) => <div className="grid gap-1">
          <Select id={id} name="sourcing_port_id" className="h-11" value={portId} disabled={!countryId} onChange={(event) => setPortId(event.target.value)}>
            <option value="">Select a port</option>
            {ports.filter((item) => item.id === portId || referenceMatches(item, portSearch))
              .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            <option value="other">Another port</option>
          </Select>
          {country && <details className="text-xs text-slate">
            <summary className="cursor-pointer">Search ports</summary>
            <TextInput type="search" aria-label="Search destination ports" placeholder="Search ports" className="mt-1 h-11"
              value={portSearch} onChange={(event) => setPortSearch(event.target.value)} />
          </details>}
        </div>}
      </Field>
      {port && <input type="hidden" name="sourcing_port" value={port.name} />}
      {portId === "other" && <Field label="Other destination port" className="min-w-0">
        {(id) => <TextInput id={id} name="sourcing_port" className="h-11" maxLength={120} required />}
      </Field>}
    </>
  );
}
