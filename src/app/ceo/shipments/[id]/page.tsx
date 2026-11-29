import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { CeoShell } from "@/components/portal/CeoShell";
import { ShipmentFlags } from "@/components/portal/ShipmentBoard";
import {
  ChecklistForm,
  DocumentList,
  DocumentUploadForm,
  OperationalUpdateForm,
  ShipmentDetailsForm,
  UpdateHistory,
} from "@/components/portal/ShipmentForms";
import { requireStaff } from "@/lib/auth";
import { vehicleTitle } from "@/lib/inventory";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Shipment" };

type Props = { params: Promise<{ id: string }> };

export default async function CeoShipmentPage({ params }: Props) {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  const { id } = await params;
  const supabase = await createClient();
  const canEdit = staff.role === "ceo";
  const [{ data: board }, { data: checklist }, { data: updates }, { data: documents }, { data: destinations }, { data: forwarders }] =
    await Promise.all([
      supabase.from("shipment_board").select("*").eq("id", id).maybeSingle(),
      supabase.from("shipment_checklist_items").select("*").eq("shipment_id", id).order("position"),
      supabase.from("shipment_updates").select("*").eq("shipment_id", id).order("created_at", { ascending: false }),
      canEdit
        ? supabase.from("shipment_documents").select("*").eq("shipment_id", id).order("created_at", { ascending: false })
        : Promise.resolve({ data: [] as never[] }),
      supabase.from("destinations").select("*").order("country").order("port"),
      supabase.from("forwarders").select("*").order("name"),
    ]);
  if (!board) notFound();
  const [{ data: vehicle }, { data: linkedOrder }] = await Promise.all([
    supabase.from("vehicles").select("id, stock_number, year, make, model").eq("id", board.vehicle_id).maybeSingle(),
    board.order_id ? supabase.from("orders").select("id, reference, status").eq("id", board.order_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  return (
    <CeoShell title={board.reference} active="Shipments" role={staff.role}>
      <p className="mb-4 text-sm text-slate">
        <Link href={routes.ceo.shipments} className="font-semibold underline underline-offset-4">
          All shipments
        </Link>
        {vehicle ? ` · ${vehicle.stock_number} · ${vehicleTitle(vehicle)}` : null}
        {linkedOrder ? (
          <>
            {" · "}
            <Link href={routes.ceo.order(linkedOrder.id)} className="font-semibold underline underline-offset-4">
              {linkedOrder.reference ?? "Order"}
            </Link>
          </>
        ) : null}
      </p>
      <ShipmentFlags row={board} />
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Shipment record</h2>
          <ShipmentDetailsForm shipment={board} destinations={destinations ?? []} forwarders={forwarders ?? []} canEdit={canEdit} />
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Export checklist</h2>
          <ChecklistForm shipmentId={board.id} items={checklist ?? []} canEdit={canEdit} />
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Operational updates</h2>
          {canEdit && <OperationalUpdateForm shipmentId={board.id} />}
          <div className={canEdit ? "mt-6" : ""}>
            <UpdateHistory updates={updates ?? []} />
          </div>
        </Card>
        {canEdit && (
          <Card className="p-6">
            <h2 className="mb-4 font-display text-base font-semibold">Documents</h2>
            <DocumentList documents={documents ?? []} />
            <div className="mt-6">
              <DocumentUploadForm shipmentId={board.id} />
            </div>
          </Card>
        )}
      </div>
    </CeoShell>
  );
}
