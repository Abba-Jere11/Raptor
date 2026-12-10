"use client";

import { useEffect, useRef, useState } from "react";
import { Field, Select, TextInput } from "@/components/ui/Field";
import type { FormReferenceValue } from "@/lib/db/types";
import { referenceMatches } from "@/lib/reference-data";

const inputClass = "h-10 w-full rounded-lg border border-[#dfe2e7] bg-white px-3 text-sm text-[#24272b] placeholder:text-[#68717b] focus:border-[#24272b] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#c62838] disabled:bg-[#f4f5f6]";
const allowedDescriptionTags = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "UL", "OL", "LI", "BLOCKQUOTE"]);

function cleanDescription(value: string) {
  const parsed = new DOMParser().parseFromString(value, "text/html");
  const copy = (node: Node, parent: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(node.textContent ?? ""));
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (!allowedDescriptionTags.has(node.tagName)) {
      for (const child of Array.from(node.childNodes)) copy(child, parent);
      return;
    }
    const element = document.createElement(node.tagName.toLowerCase());
    parent.appendChild(element);
    for (const child of Array.from(node.childNodes)) copy(child, element);
  };
  const fragment = document.createDocumentFragment();
  for (const child of Array.from(parsed.body.childNodes)) copy(child, fragment);
  return fragment;
}

export function RichDescriptionEditor({ value, disabled = false, visualReference = false }: {
  value: string;
  disabled?: boolean;
  visualReference?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(value);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.replaceChildren(cleanDescription(value));
    setHtml(editor.innerHTML);
  }, [value]);

  const format = (command: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false);
    setHtml(editorRef.current?.innerHTML ?? "");
  };

  return (
    <div className="overflow-hidden rounded-lg border border-[#dfe2e7]">
      <div className="flex flex-wrap gap-1 border-b border-[#e9eaec] bg-[#f8f8f9] p-1" role="toolbar" aria-label="Description formatting">
        {[
          ["bold", "Bold", <strong key="bold">B</strong>],
          ["italic", "Italic", <em key="italic">I</em>],
          ["underline", "Underline", <u key="underline">U</u>],
          ["insertUnorderedList", "Bulleted list", "• List"],
          ["insertOrderedList", "Numbered list", "1. List"],
        ].map(([command, label, icon]) => (
          <button key={String(command)} type="button" aria-label={String(label)} title={String(label)} disabled={disabled}
            onMouseDown={(event) => event.preventDefault()} onClick={() => format(String(command))}
            className="min-w-9 rounded px-2 py-1.5 text-sm text-[#24272b] hover:bg-white disabled:opacity-50">
            {icon}
          </button>
        ))}
      </div>
      <div ref={editorRef} role="textbox" aria-label="Vehicle description" aria-multiline="true"
        contentEditable={!disabled} suppressContentEditableWarning data-placeholder="Describe the vehicle, its specifications, condition, distinctive character and notable equipment..."
        onInput={(event) => setHtml(event.currentTarget.innerHTML)}
        className={`${visualReference ? "min-h-32" : "min-h-36"} whitespace-pre-wrap break-words p-3 text-sm leading-6 outline-none empty:before:pointer-events-none empty:before:text-[#68717b] empty:before:content-[attr(data-placeholder)] [&_blockquote]:border-l-2 [&_blockquote]:border-[#b7bcc2] [&_blockquote]:pl-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6`} />
      <textarea name="description" value={html} readOnly className="sr-only" aria-hidden="true" />
    </div>
  );
}

export function SearchableReferenceInput({
  id,
  name,
  label,
  placeholder,
  options,
  value,
  disabled = false,
}: {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  options: FormReferenceValue[];
  value: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(value);
  useEffect(() => {
    setSelected(value);
    setQuery("");
  }, [value]);
  const searchable = options.length > 20;
  const matches = options.filter((option) => referenceMatches(option, query));
  const selectedIsActive = options.some((option) => option.name === selected);
  return (
    <Field label={label}>
      {(fieldId) => (
        <div className="space-y-1.5">
          {searchable && (
            <TextInput id={`${id}-search`} type="search" aria-label={`Search ${label}`} value={query}
              onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${label.toLowerCase()}`}
              disabled={disabled} className="h-9" />
          )}
          <Select id={fieldId} name={name} value={selected} onChange={(event) => setSelected(event.target.value)}
            disabled={disabled} className={inputClass}>
            <option value="">{placeholder}</option>
            {selected && (
              <option value={selected}>{selectedIsActive ? selected : `${selected} (existing)`}</option>
            )}
            {matches.filter((option) => option.name !== selected)
              .map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
          </Select>
          {options.length === 0 && (
            <p className="text-xs text-amber-text">No active {label.toLowerCase()} values are configured. Ask the CEO or Administrator to add or activate a reference value.</p>
          )}
          {searchable && query && matches.length === 0 && (
            <p role="status" className="text-xs text-slate">No active matches.</p>
          )}
        </div>
      )}
    </Field>
  );
}

export function BodyTypeInput({
  id,
  options,
  value,
  description,
  disabled = false,
}: {
  id: string;
  options: FormReferenceValue[];
  value: string;
  description: string;
  disabled?: boolean;
}) {
  const [body, setBody] = useState(value);
  const [manualDescription, setManualDescription] = useState(description);
  const [query, setQuery] = useState("");
  useEffect(() => {
    setBody(value);
    setQuery("");
  }, [value]);
  useEffect(() => setManualDescription(description), [description]);
  const orderedOptions = [...options].sort((a, b) => {
    if (a.name === "Others") return b.name === "Others" ? 0 : 1;
    if (b.name === "Others") return -1;
    return a.name.localeCompare(b.name);
  });
  const matchingOptions = orderedOptions.filter((option) => referenceMatches(option, query));
  const bodyIsActive = orderedOptions.some((option) => option.name === body);

  return (
    <div className="space-y-2.5">
      <Field label="Body Style">
        {(fieldId) => (
          <div className="space-y-1.5">
            <Select id={fieldId} name="body" value={body} onChange={(event) => setBody(event.target.value)}
              disabled={disabled} className={inputClass}>
              <option value="">Select a body style</option>
              {body && (
                <option value={body}>{bodyIsActive ? body : `${body} (existing)`}</option>
              )}
              {matchingOptions.filter((option) => option.name !== body)
                .map((option) => <option key={option.id} value={option.name}>{option.name}</option>)}
            </Select>
            <details className="text-xs text-slate">
              <summary className="cursor-pointer">Search body styles</summary>
              <TextInput id={`${id}-search`} type="search" aria-label="Search body styles" value={query}
                onChange={(event) => setQuery(event.target.value)} placeholder="Search body styles"
                disabled={disabled} className="mt-1 h-11" />
            </details>
            {orderedOptions.length === 0 && (
              <p className="text-xs text-amber-text">No active body styles are configured. Ask the CEO or Administrator to add or activate a reference value.</p>
            )}
          </div>
        )}
      </Field>
      {body === "Others" && (
        <Field label="Describe body type *" hint="This description is saved for this vehicle only.">
          {(fieldId) => (
            <TextInput id={fieldId} name="body_description" value={manualDescription}
              onChange={(event) => setManualDescription(event.target.value)} maxLength={120} required disabled={disabled}
              placeholder="Enter this vehicle's body type" />
          )}
        </Field>
      )}
    </div>
  );
}

export function SpecificationsBuilder({ initial = [], disabled = false, visualReference = false }: {
  initial?: { name: string; value: string }[];
  disabled?: boolean;
  visualReference?: boolean;
}) {
  const [rows, setRows] = useState(initial);
  const setRow = (index: number, field: "name" | "value", next: string) => {
    setRows((current) => current.map((row, i) => i === index ? { ...row, [field]: next } : row));
  };

  return (
    <div>
      <input type="hidden" name="specifications" value={JSON.stringify(rows)} />
      <div className="overflow-x-auto rounded-lg border border-[#dfe2e7]">
        <div className={`grid min-w-[420px] grid-cols-[1fr_1.5fr_2.5rem] bg-[#f8f8f9] text-xs font-semibold text-[#24272b] ${visualReference ? "px-2 py-1.5" : "px-3 py-2"}`}>
          <span>Specification</span><span>Value</span><span className="sr-only">Actions</span>
        </div>
        {rows.map((row, index) => (
          <div key={index} data-spec-row className={`grid min-w-[420px] grid-cols-[1fr_1.5fr_2.5rem] items-center gap-2 border-t border-[#e9eaec] ${visualReference ? "px-2 py-0.5" : "px-3 py-2"}`}>
              <input aria-label={`Specification ${index + 1} name`} value={row.name} maxLength={120} disabled={disabled}
                placeholder={visualReference ? "Suspension" : "e.g. Suspension"} onChange={(event) => setRow(index, "name", event.target.value)} className={inputClass} />
              <input aria-label={`Specification ${index + 1} value`} value={row.value} maxLength={2000} disabled={disabled}
                placeholder={visualReference ? "Steel-spring sport suspension" : "e.g. Steel-spring sport suspension"} onChange={(event) => setRow(index, "value", event.target.value)} className={inputClass} />
            <button type="button" disabled={disabled} aria-label={`Remove specification ${index + 1}`}
              onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
              className={`${visualReference ? "h-7 w-7" : "h-9 w-9"} grid place-items-center rounded text-[#c62838] hover:bg-[#fcebed] disabled:opacity-50`}>
              <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path d="M4 6h12M8 6V4h4v2m-6 0 .7 10h6.6L14 6M8.5 9v4m3-4v4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        ))}
      </div>
      <button type="button" disabled={disabled} onClick={() => setRows((current) => [...current, { name: "", value: "" }])}
        className="mt-2 rounded-lg bg-[#c62838] px-3 py-2 text-sm font-semibold text-white hover:bg-[#a81f2e] disabled:opacity-50">
        + Add specification
      </button>
    </div>
  );
}

export function NumericWithUnit({
  label,
  name,
  value,
  unitName,
  unitValue,
  units,
  placeholder,
  disabled = false,
}: {
  label: string;
  name: string;
  value: number | null;
  unitName: string;
  unitValue: string;
  units: { value: string; label: string }[];
  placeholder: string;
  disabled?: boolean;
}) {
  return (
    <Field label={label}>
      {(fieldId) => (
        <div className="flex min-w-0">
          <TextInput id={fieldId} name={name} type="number" min={0} step={1} defaultValue={value ?? ""}
            placeholder={placeholder} disabled={disabled} className="h-10 rounded-r-none border-r-0 px-3 text-sm" />
          <select aria-label={`${label} unit`} name={unitName} defaultValue={unitValue} disabled={disabled}
            className="h-10 rounded-r-lg border border-[#dfe2e7] bg-[#f8f8f9] px-2 text-xs text-[#24272b] disabled:opacity-50">
            {units.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
          </select>
        </div>
      )}
    </Field>
  );
}
