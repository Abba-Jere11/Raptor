"use client";

import {
  addDocumentType,
  changeDocumentStatus,
  deleteDraftDocument,
  issueOfficeDocument,
  replaceUploadedFile,
  saveDocumentDraft,
  saveDocumentTemplate,
  saveLetterhead,
  startDocumentRevision,
  uploadOfficeDocument,
} from "@/app/ceo/documents/actions";
import { DocumentForm } from "@/app/ceo/documents/DocumentForm";
import { DocumentFields } from "@/app/ceo/documents/fields";
import { PillButton } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { DOCUMENT_STATUS_LABEL, fieldsForDocument, type DocumentField, type DocumentStatus } from "@/lib/documents/model";

type OptionGroup = { id: string; label: string };
type UploadType = { id: string; category_id: string; label: string };

type Picklists = {
  customers: { id: string; name: string; email: string }[];
  vehicles: { id: string; year: number | null; make: string | null; model: string | null; trim: string | null; stock_number: string | null }[];
  enquiries: { id: string; reference: string | null; subject: string | null }[];
  quotes: { id: string; number: string | null; status: string }[];
  orders: { id: string; reference: string | null; status: string }[];
  payments: { id: string; amount_cents: number; received_on: string; funds_cleared_in_bank: boolean }[];
  shipments: { id: string; reference: string | null }[];
};

const fileClass = "block w-full text-sm file:mr-3 file:h-10 file:rounded-full file:border file:border-silver file:bg-white file:px-4 file:text-sm file:font-semibold file:text-charcoal";

export function UploadDocumentForm({
  categories,
  types,
  picks,
}: {
  categories: OptionGroup[];
  types: UploadType[];
  picks: Picklists;
}) {
  return (
    <DocumentForm action={uploadOfficeDocument} submitLabel="Upload">
      <Field label="Document type">
        {(id) => (
          <Select id={id} name="type_id" required defaultValue="">
            <option value="" disabled>Choose a type</option>
            {categories.map((category) => {
              const rows = types.filter((row) => row.category_id === category.id);
              if (!rows.length) return null;
              return (
                <optgroup key={category.id} label={category.label}>
                  {rows.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
                </optgroup>
              );
            })}
          </Select>
        )}
      </Field>
      <Field label="File">
        {(id) => (
          <input
            id={id}
            name="file"
            type="file"
            required
            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            className={fileClass}
          />
        )}
      </Field>
      <DocumentFields fields={fieldsForDocument(null, "upload")} {...picks} />
    </DocumentForm>
  );
}

export function LetterheadForm({
  values,
}: {
  values: {
    legalName: string;
    phone: string;
    email: string;
    website: string;
    licence: string;
    businessAddress: string;
    correspondenceAddress: string;
  };
}) {
  return (
    <DocumentForm action={saveLetterhead} submitLabel="Save letterhead">
      <div className="grid gap-4">
        <Field label="Legal name">{(id) => <TextInput id={id} name="legal_name" defaultValue={values.legalName} />}</Field>
        <Field label="Telephone">{(id) => <TextInput id={id} name="phone_display" defaultValue={values.phone} />}</Field>
        <Field label="Official email">{(id) => <TextInput id={id} name="public_email" type="email" defaultValue={values.email} />}</Field>
        <Field label="Website">{(id) => <TextInput id={id} name="website_url" defaultValue={values.website} />}</Field>
        <Field label="Licence">{(id) => <TextInput id={id} name="licence" defaultValue={values.licence} />}</Field>
        <Field label="Business address">{(id) => <TextArea id={id} name="business_address" defaultValue={values.businessAddress} />}</Field>
        <Field label="Correspondence address">{(id) => <TextArea id={id} name="correspondence_address" defaultValue={values.correspondenceAddress} />}</Field>
      </div>
    </DocumentForm>
  );
}

export function AddDocumentTypeForm({ categories }: { categories: OptionGroup[] }) {
  return (
    <DocumentForm action={addDocumentType} submitLabel="Add type" variant="outline">
      <div className="grid gap-4">
        <Field label="Name">{(id) => <TextInput id={id} name="label" required />}</Field>
        <Field label="Category">
          {(id) => (
            <Select id={id} name="category_id" required defaultValue="">
              <option value="" disabled>Choose</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Layout">
          {(id) => (
            <Select id={id} name="layout_key" defaultValue="">
              <option value="">Upload only</option>
              <option value="generic">Generic document</option>
              <option value="letter">Letter</option>
              <option value="agreement">Agreement</option>
              <option value="inspection">Inspection report</option>
            </Select>
          )}
        </Field>
        <Field label="Number prefix" hint="One to four letters. Leave blank for uploads.">{(id) => <TextInput id={id} name="number_kind" maxLength={4} />}</Field>
      </div>
    </DocumentForm>
  );
}

export function TemplateForm({
  template,
}: {
  template: {
    id: string;
    name: string;
    closing: string;
    signatoryName: string;
    signatoryTitle: string;
    terms: string;
  };
}) {
  return (
    <DocumentForm action={saveDocumentTemplate} submitLabel="Save template">
      <input type="hidden" name="id" value={template.id} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Name">{(id) => <TextInput id={id} name="name" required defaultValue={template.name} />}</Field>
        <Field label="Closing">{(id) => <TextInput id={id} name="closing" defaultValue={template.closing} />}</Field>
        <Field label="Signatory name">{(id) => <TextInput id={id} name="signatory_name" defaultValue={template.signatoryName} />}</Field>
        <Field label="Signatory title">{(id) => <TextInput id={id} name="signatory_title" defaultValue={template.signatoryTitle} />}</Field>
        <Field label="Terms" className="md:col-span-2">{(id) => <TextArea id={id} name="terms" defaultValue={template.terms} />}</Field>
      </div>
    </DocumentForm>
  );
}

export function DocumentDraftForm({
  id,
  fields,
  picks,
  defaults,
}: {
  id: string;
  fields: DocumentField[];
  picks: Picklists;
  defaults: Record<string, string | null | undefined>;
}) {
  return (
    <DocumentForm action={saveDocumentDraft} submitLabel="Save draft">
      <input type="hidden" name="id" value={id} />
      <DocumentFields fields={fields} {...picks} defaults={defaults} />
    </DocumentForm>
  );
}

export function IssueDocumentForm({ id, label, reason }: { id: string; label: string; reason?: "required" }) {
  return (
    <DocumentForm action={issueOfficeDocument} submitLabel={label} variant={reason ? "outline" : "primary"}>
      <input type="hidden" name="id" value={id} />
      {reason ? <Field label="Reason for the new version">{(fieldId) => <TextInput id={fieldId} name="reason" required />}</Field> : null}
    </DocumentForm>
  );
}

export function StartRevisionForm({ id }: { id: string }) {
  return (
    <DocumentForm action={startDocumentRevision} submitLabel="Start a new version">
      <input type="hidden" name="id" value={id} />
      <Field label="Reason">{(fieldId) => <TextArea id={fieldId} name="reason" required />}</Field>
    </DocumentForm>
  );
}

export function ReplaceFileForm({ id }: { id: string }) {
  return (
    <DocumentForm action={replaceUploadedFile} submitLabel="Store a new version">
      <input type="hidden" name="id" value={id} />
      <Field label="Replacement file">{(fieldId) => <input id={fieldId} name="file" type="file" required className={fileClass} />}</Field>
      <Field label="Reason">{(fieldId) => <TextInput id={fieldId} name="reason" required />}</Field>
    </DocumentForm>
  );
}

export function DocumentStatusForms({ id, transitions }: { id: string; transitions: DocumentStatus[] }) {
  if (!transitions.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {transitions.map((status) => (
        <form key={status} action={changeDocumentStatus}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value={status} />
          <PillButton type="submit" variant="outline" size="sm" arrow={false}>
            {DOCUMENT_STATUS_LABEL[status]}
          </PillButton>
        </form>
      ))}
    </div>
  );
}

export function DeleteDraftForm({ id }: { id: string }) {
  return (
    <form action={deleteDraftDocument}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="text-sm font-semibold text-crimson hover:underline">Delete draft</button>
    </form>
  );
}
