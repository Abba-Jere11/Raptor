"use client";

import { useEffect, useState } from "react";
import { Field, Select, TextInput } from "@/components/ui/Field";
import type { FormReferenceValue } from "@/lib/db/types";
import { activeReferenceOptions, referenceMatches } from "@/lib/reference-data";

type ModelOption = Pick<FormReferenceValue, "id" | "name" | "parent_id" | "aliases">;
type ModelResponse = { items: ModelOption[]; hasMore: boolean };
type ModelResult = { key: string; items: ModelOption[]; hasMore: boolean; error?: string };

function isModelResponse(value: unknown): value is ModelResponse {
  if (!value || typeof value !== "object" || !("items" in value) || !("hasMore" in value)) return false;
  return typeof value.hasMore === "boolean" && Array.isArray(value.items) && value.items.every((item: unknown) =>
    Boolean(item && typeof item === "object" && "id" in item && typeof item.id === "string"
      && "name" in item && typeof item.name === "string" && "parent_id" in item && typeof item.parent_id === "string"
      && "aliases" in item && Array.isArray(item.aliases) && item.aliases.every((alias: unknown) => typeof alias === "string")));
}

export function VehicleReferenceFields({
  values,
  initialMake = "",
  initialModel = "",
  initialMakeManual = false,
  initialModelManual = false,
  initialMakeId = null,
  initialModelId = null,
  prefix = "",
  required = false,
  disabled = false,
  homeLayout = false,
  allowManual = false,
}: {
  values: FormReferenceValue[];
  initialMake?: string;
  initialModel?: string;
  initialMakeManual?: boolean;
  initialModelManual?: boolean;
  initialMakeId?: string | null;
  initialModelId?: string | null;
  prefix?: string;
  required?: boolean;
  disabled?: boolean;
  homeLayout?: boolean;
  allowManual?: boolean;
}) {
  const other = "__manual__";
  const [make, setMake] = useState(initialMake);
  const [model, setModel] = useState(initialModel);
  const [makeTouched, setMakeTouched] = useState(false);
  const [modelTouched, setModelTouched] = useState(false);
  const [makeSearch, setMakeSearch] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [modelPage, setModelPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<ModelResult | null>(null);
  const [chosenModel, setChosenModel] = useState<ModelOption | null>(null);
  const makes = activeReferenceOptions(values, "make");
  const makeIsManual = make === other || (make === initialMake && initialMakeManual);
  const modelIsManual = model === other || (make === initialMake && model === initialModel && initialModelManual);
  const selectedMake = makeIsManual ? undefined : makes.find((item) => item.name === make);
  const makeId = selectedMake?.id ?? "";
  const resultKey = JSON.stringify([makeId, modelSearch, modelPage, retry]);
  useEffect(() => {
    if (!makeId) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ make: makeId, q: modelSearch, page: String(modelPage) });
        const response = await fetch(`/api/reference-models?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load models. Please try again.");
        const data: unknown = await response.json();
        if (!isModelResponse(data)) throw new Error("The model search returned an invalid response.");
        setResult({ key: resultKey, ...data });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ key: resultKey, items: [], hasMore: false, error: error instanceof Error ? error.message : "Could not load models." });
        }
      }
    }, 200);
    return () => { controller.abort(); window.clearTimeout(timeout); };
  }, [makeId, modelPage, modelSearch, resultKey]);
  const currentResult = result?.key === resultKey ? result : null;
  const models = currentResult?.items ?? [];
  const selectedModel = modelIsManual ? undefined : models.find((item) => item.name === model)
    ?? (chosenModel?.parent_id === makeId && chosenModel.name === model ? chosenModel : undefined);
  const legacyMake = initialMake && !makes.some((item) => item.name === initialMake);
  const matchingMakes = makes.filter((item) => !(initialMakeManual && item.name === initialMake) && (item.name === make || referenceMatches(item, makeSearch)));
  const matchingModels = models.filter((item) => !(initialModelManual && make === initialMake && item.name === initialModel));
  const retainedModel = model && !matchingModels.some((item) => item.name === model);
  const fieldClass = homeLayout ? "min-w-0" : undefined;

  return (
    <>
      <Field label="Make" className={fieldClass}>
        {(id) => (
          <div className="grid gap-1">
            {!homeLayout && <TextInput type="search" aria-label="Search makes" placeholder="Search makes" value={makeSearch}
              onChange={(event) => setMakeSearch(event.target.value)} disabled={disabled} />}
            <Select id={id} name={make === other ? undefined : `${prefix}make`} value={make} required={required} disabled={disabled}
              className={homeLayout ? "h-11" : undefined}
              onChange={(event) => {
                const next = event.target.value;
                setMake(next);
                setModel(next === other ? other : next === initialMake ? initialModel : "");
                setMakeTouched(true);
                setModelTouched(true);
                setChosenModel(null);
                setModelPage(0);
                setModelSearch("");
              }}>
              <option value="">{homeLayout ? "Select a make" : `Choose a make${required ? "" : " (optional)"}`}</option>
              {(legacyMake || initialMakeManual) && <option value={initialMake}>{initialMake} (existing)</option>}
              {matchingMakes.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
              {allowManual && <option value={other}>Other - enter manually</option>}
            </Select>
            {makes.length === 0 && (
              <p className="text-xs text-amber-text">No active vehicle makes are configured. Ask the CEO or Administrator to add or activate a reference value.</p>
            )}
            {homeLayout && <details className="text-xs text-slate">
              <summary className="cursor-pointer">Search makes</summary>
              <TextInput type="search" aria-label="Search makes" placeholder="Search makes" value={makeSearch}
                onChange={(event) => setMakeSearch(event.target.value)} disabled={disabled} className="mt-1 h-11" />
            </details>}
            {make === other && <TextInput name={`${prefix}make`} aria-label="Other make" maxLength={120} required disabled={disabled} className={homeLayout ? "h-11" : undefined} />}
            <input type="hidden" name={`${prefix}make_id`} value={makeTouched
              ? selectedMake?.id ?? (make === initialMake ? initialMakeId ?? "" : "")
              : initialMakeId ?? ""} />
            <input type="hidden" name={`${prefix}make_manual`} value={makeIsManual ? "1" : "0"} />
          </div>
        )}
      </Field>
      <Field label="Model" className={fieldClass}>
        {(id) => (
          <div className="grid gap-1">
            {!homeLayout && <TextInput type="search" aria-label="Search models" placeholder="Search models" value={modelSearch}
              onChange={(event) => { setModelSearch(event.target.value); setModelPage(0); }}
              maxLength={120} disabled={disabled || !selectedMake} />}
            <Select id={id} name={model === other ? undefined : `${prefix}model`} value={model} required={required} disabled={disabled || !make || make === other}
              className={homeLayout ? "h-11" : undefined} onChange={(event) => {
                setModel(event.target.value);
                setModelTouched(true);
                setChosenModel(models.find((item) => item.name === event.target.value) ?? null);
              }}>
              <option value="">{homeLayout ? "Select a model" : `Choose a model${required ? "" : " (optional)"}`}</option>
              {retainedModel && model !== other && <option value={model}>{model} (selected)</option>}
              {matchingModels.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
              {allowManual && <option value={other}>Other - enter manually</option>}
            </Select>
            {homeLayout && <details className="text-xs text-slate">
              <summary className="cursor-pointer">Search models</summary>
              <TextInput type="search" aria-label="Search models" placeholder="Search models" value={modelSearch}
                onChange={(event) => { setModelSearch(event.target.value); setModelPage(0); }}
                maxLength={120} disabled={disabled || !selectedMake} className="mt-1 h-11" />
            </details>}
            {model === other && <TextInput name={`${prefix}model`} aria-label="Other model" maxLength={120} required={required} disabled={disabled} className={homeLayout ? "h-11" : undefined} />}
            <input type="hidden" name={`${prefix}model_id`} value={modelTouched
              ? selectedModel?.id ?? (make === initialMake && model === initialModel ? initialModelId ?? "" : "")
              : initialModelId ?? ""} />
            <input type="hidden" name={`${prefix}model_manual`} value={modelIsManual ? "1" : "0"} />
            {selectedMake && !currentResult && <p className="text-xs">Loading models...</p>}
            {currentResult?.error && (
              <p role="alert" className="text-xs text-crimson">
                {currentResult.error}{" "}
                <button type="button" className="underline" onClick={() => setRetry((value) => value + 1)}>Retry</button>
              </p>
            )}
            {selectedMake && currentResult && !currentResult.error && models.length === 0 && (
              <p className="text-xs text-amber-text">
                {modelSearch ? "No models match this search." : "No active models are configured for this make."}
              </p>
            )}
            {selectedMake && currentResult && !currentResult.error && (modelPage > 0 || currentResult.hasMore) && (
              <div className="flex gap-3 text-xs">
                {modelPage > 0 && <button type="button" onClick={() => setModelPage((page) => page - 1)}>Previous models</button>}
                {currentResult.hasMore && <button type="button" onClick={() => setModelPage((page) => page + 1)}>More models</button>}
              </div>
            )}
          </div>
        )}
      </Field>
    </>
  );
}

export function VehicleSpecSelect({
  id,
  name,
  value,
  options,
  disabled = false,
  className,
}: {
  id: string;
  name: string;
  value: string;
  options: FormReferenceValue[];
  disabled?: boolean;
  className?: string;
}) {
  const legacy = value && !options.some((option) => option.name === value);
  return (
    <Select id={id} name={name} defaultValue={value} disabled={disabled} className={className}>
      <option value="">Not specified</option>
      {legacy && <option value={value}>{value} (existing)</option>}
      {options.map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
    </Select>
  );
}
