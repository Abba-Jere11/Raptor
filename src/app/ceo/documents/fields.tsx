"use client";

import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import type { DocumentField } from "@/lib/documents/model";
import { vehicleTitle } from "@/lib/quotes";

type Option = { value: string; label: string };

export function DocumentFields({
  fields,
  customers,
  vehicles,
  enquiries,
  quotes,
  orders,
  payments,
  shipments,
  defaults,
}: {
  fields: DocumentField[];
  customers: { id: string; name: string; email: string }[];
  vehicles: { id: string; year: number | null; make: string | null; model: string | null; trim: string | null; stock_number: string | null }[];
  enquiries: { id: string; reference: string | null; subject: string | null }[];
  quotes: { id: string; number: string | null; status: string }[];
  orders: { id: string; reference: string | null; status: string }[];
  payments: { id: string; amount_cents: number; received_on: string; funds_cleared_in_bank: boolean }[];
  shipments: { id: string; reference: string | null }[];
  defaults?: Record<string, string | null | undefined>;
}) {
  const show = (field: DocumentField) => fields.includes(field);
  const value = (key: string) => defaults?.[key] ?? "";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {show("title") ? (
        <Field label="Title">{(id) => <TextInput id={id} name="title" required defaultValue={value("title")} />}</Field>
      ) : null}
      {show("recipient") ? (
        <>
          <Field label="Recipient name">{(id) => <TextInput id={id} name="recipient_name" required defaultValue={value("recipient_name")} />}</Field>
          <Field label="Recipient address" className="md:col-span-2">{(id) => <TextArea id={id} name="recipient_address" required defaultValue={value("recipient_address")} />}</Field>
        </>
      ) : null}
      {show("subject") ? <Field label="Subject" className="md:col-span-2">{(id) => <TextInput id={id} name="subject" required defaultValue={value("subject")} />}</Field> : null}
      {show("body") ? <Field label="Body" className="md:col-span-2">{(id) => <TextArea id={id} name="body" className="min-h-48" required={fields.includes("recipient")} defaultValue={value("body")} />}</Field> : null}
      {show("description") ? <Field label="Description" className="md:col-span-2">{(id) => <TextArea id={id} name="description" defaultValue={value("description")} />}</Field> : null}
      {show("signatory") ? (
        <>
          <Field label="Signatory name">{(id) => <TextInput id={id} name="signatory_name" defaultValue={value("signatory_name")} />}</Field>
          <Field label="Signatory title">{(id) => <TextInput id={id} name="signatory_title" defaultValue={value("signatory_title")} />}</Field>
        </>
      ) : null}
      {show("customer") ? <Association name="customer" label="Customer" value={value("customer")} options={customers.map((row) => ({ value: row.id, label: `${row.name} · ${row.email}` }))} /> : null}
      {show("vehicle") ? <Association name="vehicle" label="Vehicle" value={value("vehicle")} options={vehicles.map((row) => ({ value: row.id, label: `${row.stock_number ?? "Stock"} · ${vehicleTitle(row)}` }))} /> : null}
      {show("enquiry") ? <Association name="enquiry" label="Enquiry" value={value("enquiry")} options={enquiries.map((row) => ({ value: row.id, label: row.reference ?? row.subject ?? row.id }))} /> : null}
      {show("quote") ? <Association name="quote" label="Quotation" value={value("quote")} options={quotes.map((row) => ({ value: row.id, label: row.number ?? `Draft · ${row.status}` }))} /> : null}
      {show("order") ? <Association name="order" label="Order" value={value("order")} options={orders.map((row) => ({ value: row.id, label: `${row.reference ?? row.id} · ${row.status}` }))} /> : null}
      {show("payment") ? <Association name="payment" label="Payment" value={value("payment")} options={payments.map((row) => ({ value: row.id, label: `${row.received_on} · ${(row.amount_cents / 100).toFixed(2)} USD${row.funds_cleared_in_bank ? "" : " · not cleared"}` }))} /> : null}
      {show("shipment") ? <Association name="shipment" label="Shipment" value={value("shipment")} options={shipments.map((row) => ({ value: row.id, label: row.reference ?? row.id }))} /> : null}
      {show("issueDate") ? <Field label="Issue date">{(id) => <TextInput id={id} name="issue_date" type="date" defaultValue={value("issue_date")} />}</Field> : null}
      {show("expiry") ? <Field label="Expiry date">{(id) => <TextInput id={id} name="expiry_date" type="date" defaultValue={value("expiry_date")} />}</Field> : null}
      {show("notes") ? <Field label="Internal notes" className="md:col-span-2">{(id) => <TextArea id={id} name="notes" defaultValue={value("notes")} />}</Field> : null}
    </div>
  );
}

function Association({ name, label, options, value }: { name: string; label: string; options: Option[]; value?: string }) {
  return (
    <Field label={label}>
      {(id) => (
        <Select id={id} name={name} defaultValue={value ?? ""}>
          <option value="">None</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
      )}
    </Field>
  );
}
