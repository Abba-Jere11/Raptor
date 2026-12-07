"use client";

import { useActionState, useState } from "react";
import { PillButton } from "@/components/ui/Button";
import { Field, SearchBox, Select, TextArea, TextInput } from "@/components/ui/Field";
import type { FormReferenceCategory, FormReferenceValue } from "@/lib/db/types";
import { addReference, updateReference } from "@/lib/reference-actions";
import { activeReferenceOptions, REFERENCE_CATEGORIES, referenceCategory, referenceMatches } from "@/lib/reference-data";

type ValueWithUsage = FormReferenceValue & { usage: number };

const USAGE_LABEL: Record<FormReferenceCategory, string> = {
  make: "vehicles, sourcing and models",
  model: "vehicles and sourcing",
  body: "vehicles and sourcing",
  fuel: "vehicles",
  transmission: "vehicles",
  drivetrain: "vehicles",
  condition: "sourcing",
  country: "destinations, sourcing and ports",
  port: "destinations and sourcing",
  shipping_method: "destination rates and shipments",
};

function Feedback({ state }: { state: { error?: string; ok?: string } }) {
  if (state.error) return <p role="alert" className="text-sm text-crimson">{state.error}</p>;
  if (state.ok) return <p role="status" className="text-sm text-success">{state.ok}</p>;
  return null;
}

function ReferenceRow({ value, parent }: { value: ValueWithUsage; parent?: FormReferenceValue }) {
  const [state, action, pending] = useActionState(updateReference.bind(null, value.id), {});
  return (
    <form action={action} className="grid gap-2 border-b border-platinum py-3 md:grid-cols-[1fr_1fr_160px_auto]">
      <TextInput name="name" aria-label={`Value: ${value.name}`} defaultValue={value.name} maxLength={120} required readOnly={value.usage > 0} />
      <div className="text-sm text-slate">
        {parent && <p>{parent.name}</p>}
        <p>Known uses ({USAGE_LABEL[value.category]}): {value.usage}</p>
        {value.usage > 0 && <p>In-use names are preserved.</p>}
      </div>
      <Select name="status" aria-label={`Status: ${value.name}`} defaultValue={value.active ? "active" : "inactive"}>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </Select>
      <PillButton type="submit" variant="outline" size="sm" arrow={false} disabled={pending}>Save</PillButton>
      <details className="md:col-span-4">
        <summary className="cursor-pointer text-sm">Aliases and alternative names</summary>
        <Field label={`Aliases for ${value.name}`} hint="One per line. Aliases help people find this value.">
          {(id) => <TextArea id={id} name="aliases" defaultValue={(value.aliases ?? []).join("\n")} rows={3} />}
        </Field>
      </details>
      <div className="md:col-span-4"><Feedback state={state} /></div>
    </form>
  );
}

export function ReferenceManager({ values }: { values: ValueWithUsage[] }) {
  const [category, setCategory] = useState<FormReferenceCategory>("make");
  const [search, setSearch] = useState("");
  const [parentSearch, setParentSearch] = useState("");
  const [parentId, setParentId] = useState("");
  const [state, action, pending] = useActionState(addReference, {});
  const definition = referenceCategory(category);
  const parentValues = definition?.parent ? activeReferenceOptions(values, definition.parent) : [];
  const matchingParents = parentValues.filter((value) => value.id === parentId || referenceMatches(value, parentSearch));
  const byId = new Map(values.map((value) => [value.id, value]));
  const visible = values.filter((value) => {
    const parentName = value.parent_id ? byId.get(value.parent_id)?.name ?? "" : "";
    return value.category === category && (referenceMatches(value, search) || parentName.toLowerCase().includes(search.trim().toLowerCase()));
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Reference category">
            {(id) => (
              <Select id={id} value={category} onChange={(event) => {
                const next = referenceCategory(event.target.value);
                if (next) {
                  setCategory(next.value);
                  setParentSearch("");
                  setParentId("");
                }
              }}>
                {REFERENCE_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
            )}
          </Field>
          <div className="self-end"><SearchBox label="Search reference values" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search values" /></div>
        </div>
        <p className="mt-4 text-sm text-slate">
          Imported values start inactive for review. Known uses count exact normalized matches and dependent values; historical free-text references may need separate review.
        </p>
        <div className="mt-4 border-t border-charcoal">
          {visible.map((value) => (
            <ReferenceRow key={`${value.id}-${value.updated_at}`} value={value} parent={value.parent_id ? byId.get(value.parent_id) : undefined} />
          ))}
          {visible.length === 0 && <p className="py-4 text-sm text-slate">No matching values.</p>}
        </div>
      </div>
      <form action={action} className="grid content-start gap-4 rounded-card border border-silver p-6">
        <h2 className="font-display text-base font-semibold">Add {definition?.label.toLowerCase()}</h2>
        <input type="hidden" name="category" value={category} />
        {definition?.parent && (
          <>
            <SearchBox label={`Search ${definition.parent} values`} value={parentSearch} onChange={(event) => setParentSearch(event.target.value)} placeholder={`Search ${definition.parent}`} />
            <Field label={definition.parent === "make" ? "Make" : "Country"}>
              {(id) => (
                <Select id={id} name="parent_id" required value={parentId} onChange={(event) => setParentId(event.target.value)}>
                  <option value="">Choose an active {definition.parent}</option>
                  {matchingParents.map((value) => <option key={value.id} value={value.id}>{value.name}</option>)}
                </Select>
              )}
            </Field>
          </>
        )}
        <Field label="Value">{(id) => <TextInput id={id} name="name" maxLength={120} required />}</Field>
        <PillButton type="submit" variant="dark" disabled={pending || Boolean(definition?.parent && !parentValues.length)}>Add value</PillButton>
        {definition?.parent && !parentValues.length && <p className="text-sm text-slate">Activate a parent value first.</p>}
        <Feedback state={state} />
      </form>
    </div>
  );
}
