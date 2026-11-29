"use client";

import { useActionState, useState, useTransition } from "react";
import { PillButton } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import type { ActionState } from "@/app/ceo/actions";
import type {
  Destination,
  Forwarder,
  Shipment,
  ShipmentChecklistItem,
  ShipmentDocument,
  ShipmentUpdate,
  Vehicle,
} from "@/lib/db/types";
import { formatDateTime } from "@/lib/format";
import { addForwarder } from "@/lib/destination-actions";
import {
  addShipmentUpdate,
  createShipment,
  shipmentDocumentUrl,
  toggleChecklistItem,
  updateShipment,
  uploadShipmentDocument,
} from "@/lib/shipment-actions";
import {
  DELAY_REASON_OPTIONS,
  SHIPMENT_DOCUMENT_KIND_LABEL,
  SHIPMENT_STAGE_LABEL,
  SHIPMENT_STAGES,
  toDatetimeLocal,
} from "@/lib/shipments";
import { vehicleTitle } from "@/lib/inventory";

function Message({ state }: { state: ActionState }) {
  if (state.error) return <p className="text-sm text-crimson" role="alert">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-success" role="status">{state.ok}</p>;
  return null;
}

export function CreateShipmentForm({
  vehicles,
  destinations,
  orders = [],
}: {
  vehicles: Pick<Vehicle, "id" | "stock_number" | "year" | "make" | "model">[];
  destinations: Destination[];
  orders?: { id: string; reference: string | null; vehicle_id: string; status: string }[];
}) {
  const [state, action, pending] = useActionState(createShipment, {});
  return (
    <form action={action} className="grid gap-4">
      <Field label="Vehicle">
        {(id) => (
          <Select id={id} name="vehicle_id" required defaultValue="">
            <option value="" disabled>
              Choose a vehicle
            </option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.stock_number} · {vehicleTitle(v)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Destination (optional)">
        {(id) => (
          <Select id={id} name="destination_id" defaultValue="">
            <option value="">To confirm</option>
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.port}, {d.country}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {orders.length > 0 && (
        <Field label="Order (optional)" hint="Linked orders keep booking locked until paid in full, unless the CEO records an override.">
          {(id) => (
            <Select id={id} name="order_id" defaultValue="">
              <option value="">Vehicle only</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.reference ?? "Order"} · {o.status.replaceAll("_", " ")}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <PillButton type="submit" variant="primary" disabled={pending}>
        Create shipment record
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function AddForwarderForm() {
  const [state, action, pending] = useActionState(addForwarder, {});
  return (
    <form action={action} key={state.ok} className="grid gap-4">
      <Field label="Forwarder name" hint="Use the name Raptors actually works with. Nothing is invented here.">
        {(id) => <TextInput id={id} name="name" maxLength={120} required />}
      </Field>
      <Field label="Notes (staff)">{(id) => <TextInput id={id} name="notes" maxLength={500} />}</Field>
      <PillButton type="submit" variant="outline" arrow={false} disabled={pending}>
        Add forwarder
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function ShipmentDetailsForm({
  shipment,
  destinations,
  forwarders,
  canEdit,
}: {
  shipment: Shipment;
  destinations: Destination[];
  forwarders: Forwarder[];
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(updateShipment.bind(null, shipment.id), {});
  const linkedLock = shipment.order_id
    ? "This shipment is linked to an order. Booking, forwarder, vessel details and the funds-cleared tick wait until the order is paid in full, unless the CEO records an override."
    : null;
  if (!canEdit) {
    return (
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate">Stage</dt>
          <dd className="font-medium">{SHIPMENT_STAGE_LABEL[shipment.stage]}</dd>
        </div>
        <div>
          <dt className="text-slate">Forwarder</dt>
          <dd>{forwarders.find((f) => f.id === shipment.forwarder_id)?.name ?? "Not set"}</dd>
        </div>
        <div>
          <dt className="text-slate">Vessel cut-off</dt>
          <dd>{shipment.vessel_cutoff_at ? formatDateTime(shipment.vessel_cutoff_at) : "Not set"}</dd>
        </div>
        <div>
          <dt className="text-slate">72-hour deadline</dt>
          <dd>{shipment.deadline_72h_at ? formatDateTime(shipment.deadline_72h_at) : "Set a cut-off to calculate"}</dd>
        </div>
      </dl>
    );
  }
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {linkedLock && <p className="sm:col-span-2 rounded-panel bg-amber-bg p-3 text-sm text-amber-text">{linkedLock}</p>}
      <Field label="Stage">
        {(id) => (
          <Select id={id} name="stage" defaultValue={shipment.stage}>
            {SHIPMENT_STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {SHIPMENT_STAGE_LABEL[stage]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Destination">
        {(id) => (
          <Select id={id} name="destination_id" defaultValue={shipment.destination_id ?? ""}>
            <option value="">To confirm</option>
            {destinations.map((d) => (
              <option key={d.id} value={d.id}>
                {d.port}, {d.country}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Forwarder">
        {(id) => (
          <Select id={id} name="forwarder_id" defaultValue={shipment.forwarder_id ?? ""}>
            <option value="">Not assigned</option>
            {forwarders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Method">{(id) => <TextInput id={id} name="method" defaultValue={shipment.method ?? ""} maxLength={40} />}</Field>
      <Field label="Booking reference">
        {(id) => <TextInput id={id} name="booking_reference" defaultValue={shipment.booking_reference ?? ""} maxLength={80} />}
      </Field>
      <Field label="Bill of lading">
        {(id) => <TextInput id={id} name="bill_of_lading" defaultValue={shipment.bill_of_lading ?? ""} maxLength={80} />}
      </Field>
      <Field label="Vessel">{(id) => <TextInput id={id} name="vessel_name" defaultValue={shipment.vessel_name ?? ""} maxLength={80} />}</Field>
      <Field label="Container">
        {(id) => <TextInput id={id} name="container_number" defaultValue={shipment.container_number ?? ""} maxLength={40} />}
      </Field>
      <Field label="ITN (recorded by the forwarder)">
        {(id) => <TextInput id={id} name="itn" defaultValue={shipment.itn ?? ""} maxLength={40} />}
      </Field>
      <Field label="Port of loading">
        {(id) => <TextInput id={id} name="port_of_loading" defaultValue={shipment.port_of_loading ?? ""} maxLength={80} />}
      </Field>
      <Field label="Consignee name">
        {(id) => <TextInput id={id} name="consignee_name" defaultValue={shipment.consignee_name ?? ""} maxLength={120} />}
      </Field>
      <Field label="Arrival range">
        {(id) => <TextInput id={id} name="arrival_range" defaultValue={shipment.arrival_range ?? ""} maxLength={80} />}
      </Field>
      <Field label="Vessel cut-off" hint="The 72-hour deadline is this time minus 72 hours.">
        {(id) => <TextInput id={id} name="vessel_cutoff_at" type="datetime-local" defaultValue={toDatetimeLocal(shipment.vessel_cutoff_at)} />}
      </Field>
      <label className="flex items-start gap-3 rounded-panel border border-platinum p-4 text-sm sm:col-span-2">
        <input type="checkbox" name="delayed" defaultChecked={shipment.delayed} className="mt-0.5 h-4 w-4 accent-crimson" />
        <span>
          <span className="font-semibold">Delay reported</span>
          <span className="block text-slate">Operational flag only. Buyers are not notified until Milestone 7B.</span>
        </span>
      </label>
      <Field label="Delay reason" className="sm:col-span-2">
        {(id) => (
          <Select id={id} name="delay_reason" defaultValue={shipment.delay_reason ?? ""}>
            <option value="">None</option>
            {DELAY_REASON_OPTIONS.map((reason) => (
              <option key={reason} value={reason}>
                {reason}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Internal notes" className="sm:col-span-2">
        {(id) => <TextArea id={id} name="notes" defaultValue={shipment.notes ?? ""} maxLength={2000} />}
      </Field>
      {shipment.deadline_72h_at && (
        <p className="text-sm text-slate sm:col-span-2">
          72-hour deadline: <span className="font-semibold text-charcoal">{formatDateTime(shipment.deadline_72h_at)}</span> UTC
        </p>
      )}
      <div className="sm:col-span-2">
        <PillButton type="submit" variant="dark" disabled={pending}>
          Save shipment
        </PillButton>
      </div>
      <div className="sm:col-span-2">
        <Message state={state} />
      </div>
    </form>
  );
}

export function ChecklistForm({
  shipmentId,
  items,
  canEdit,
}: {
  shipmentId: string;
  items: ShipmentChecklistItem[];
  canEdit: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <ul className="divide-y divide-platinum">
      {items.map((item) => (
        <li key={item.id} className="flex items-start justify-between gap-3 py-3">
          <div>
            <p className={item.done ? "font-medium text-charcoal" : "text-charcoal"}>{item.label}</p>
            {item.done_at && <p className="text-xs text-slate">Done {formatDateTime(item.done_at)}</p>}
          </div>
          {canEdit ? (
            <PillButton
              type="button"
              variant="outline"
              size="sm"
              arrow={false}
              disabled={pending}
              onClick={() => start(() => { void toggleChecklistItem(item.id, shipmentId, !item.done); })}
            >
              {item.done ? "Undo" : "Mark done"}
            </PillButton>
          ) : (
            <span className="text-sm text-slate">{item.done ? "Done" : "Open"}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function OperationalUpdateForm({ shipmentId }: { shipmentId: string }) {
  const [state, action, pending] = useActionState(addShipmentUpdate.bind(null, shipmentId), {});
  const [delayed, setDelayed] = useState(false);
  return (
    <form action={action} key={state.ok} className="grid gap-4">
      <Field label="Stage (optional)">
        {(id) => (
          <Select id={id} name="stage" defaultValue="">
            <option value="">No stage change</option>
            {SHIPMENT_STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {SHIPMENT_STAGE_LABEL[stage]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Place">{(id) => <TextInput id={id} name="place" maxLength={120} />}</Field>
      <Field label="When">{(id) => <TextInput id={id} name="occurred_at" type="datetime-local" />}</Field>
      <Field label="Operational note">
        {(id) => <TextArea id={id} name="note" required maxLength={500} />}
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="delayed" checked={delayed} onChange={(e) => setDelayed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-crimson" />
        <span>Record a delay (internal). This does not email the customer.</span>
      </label>
      {delayed && (
        <>
          <Field label="Delay reason">
            {(id) => (
              <Select id={id} name="delay_reason" required>
                {DELAY_REASON_OPTIONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="New arrival range">{(id) => <TextInput id={id} name="new_arrival_range" maxLength={80} />}</Field>
        </>
      )}
      <p className="text-xs text-slate">
        The Administrator does not write to customers. Journey Tracker emails wait for Milestone 7B and use CEO-approved templates.
      </p>
      <PillButton type="submit" variant="dark" disabled={pending}>
        Record update
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function UpdateHistory({ updates }: { updates: ShipmentUpdate[] }) {
  if (updates.length === 0) return <p className="text-sm text-slate">No operational updates yet.</p>;
  return (
    <ol className="divide-y divide-platinum border-t border-charcoal">
      {updates.map((update) => (
        <li key={update.id} className="py-3">
          <p className="text-sm font-medium">
            {update.delayed ? "Delay" : "Update"}
            {update.stage ? ` · ${SHIPMENT_STAGE_LABEL[update.stage]}` : ""}
            {update.place ? ` · ${update.place}` : ""}
          </p>
          <p className="text-sm">{update.note}</p>
          <p className="text-xs text-slate">{formatDateTime(update.occurred_at)}</p>
        </li>
      ))}
    </ol>
  );
}

export function DocumentUploadForm({ shipmentId }: { shipmentId: string }) {
  const [state, action, pending] = useActionState(uploadShipmentDocument.bind(null, shipmentId), {});
  return (
    <form action={action} key={state.ok} className="grid gap-4">
      <Field label="Label">{(id) => <TextInput id={id} name="label" required maxLength={120} />}</Field>
      <Field label="Type">
        {(id) => (
          <Select id={id} name="kind" defaultValue="other">
            {Object.entries(SHIPMENT_DOCUMENT_KIND_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="File">
        {(id) => <input id={id} name="file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" />}
      </Field>
      <PillButton type="submit" variant="outline" arrow={false} disabled={pending}>
        Upload document
      </PillButton>
      <Message state={state} />
    </form>
  );
}

export function DocumentList({ documents }: { documents: ShipmentDocument[] }) {
  const [pending, start] = useTransition();
  if (documents.length === 0) return <p className="text-sm text-slate">No documents stored.</p>;
  return (
    <ul className="divide-y divide-platinum">
      {documents.map((doc) => (
        <li key={doc.id} className="flex items-center justify-between gap-3 py-3">
          <div>
            <p className="font-medium">{doc.label}</p>
            <p className="text-xs text-slate">
              {SHIPMENT_DOCUMENT_KIND_LABEL[doc.kind]} · {formatDateTime(doc.created_at)}
            </p>
          </div>
          <PillButton
            type="button"
            variant="outline"
            size="sm"
            arrow={false}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await shipmentDocumentUrl(doc.storage_path);
                if (result.url) window.open(result.url, "_blank", "noopener,noreferrer");
              })
            }
          >
            Open
          </PillButton>
        </li>
      ))}
    </ul>
  );
}
