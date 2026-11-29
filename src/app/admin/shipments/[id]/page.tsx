import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { AdminShell } from "@/components/portal/AdminShell";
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

export const metadata: Metadata = { title: "Administrator · Shipment" };

type Props = { params: Promise<{ id: string }> };

export default async function AdminShipmentPage({ params }: Props) {
  await requireStaff(["administrator"]);
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: board }, { data: checklist }, { data: updates }, { data: documents }, { data: destinations }, { data: forwarders }] =
    await Promise.all([
      supabase.from("shipment_board").select("*").eq("id", id).maybeSingle(),
      supabase.from("shipment_checklist_items").select("*").eq("shipment_id", id).order("position"),
      supabase.from("shipment_updates").select("*").eq("shipment_id", id).order("created_at", { ascending: false }),
      supabase.from("shipment_documents").select("*").eq("shipment_id", id).order("created_at", { ascending: false }),
      supabase.from("destinations").select("*").order("country").order("port"),
      supabase.from("forwarders").select("*").order("name"),
    ]);
  if (!board) notFound();
  const { data: vehicle } = await supabase
    .from("vehicles")
    .select("id, stock_number, year, make, model")
    .eq("id", board.vehicle_id)
    .maybeSingle();

  return (
    <AdminShell title={`${board.reference}`} active="Shipments">
      <p className="mb-4 text-sm text-slate">
        <Link href={routes.admin.shipments} className="font-semibold underline underline-offset-4">
          Shipment board
        </Link>
        {vehicle ? ` · ${vehicle.stock_number} · ${vehicleTitle(vehicle)}` : null}. Internal record only — there is no customer email on
        this page.
      </p>
      <ShipmentFlags row={board} />
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Shipment record</h2>
          <ShipmentDetailsForm shipment={board} destinations={destinations ?? []} forwarders={forwarders ?? []} canEdit />
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Export checklist</h2>
          <p className="mb-3 text-sm text-slate">The platform records status. Licensed forwarders do the filing.</p>
          <ChecklistForm shipmentId={board.id} items={checklist ?? []} canEdit />
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Operational update</h2>
          <OperationalUpdateForm shipmentId={board.id} />
          <div className="mt-6">
            <h3 className="font-display text-sm font-semibold">History</h3>
            <UpdateHistory updates={updates ?? []} />
          </div>
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Documents</h2>
          <DocumentList documents={documents ?? []} />
          <div className="mt-6">
            <DocumentUploadForm shipmentId={board.id} />
          </div>
        </Card>
      </div>
    </AdminShell>
  );
}
