import type { Metadata } from "next";
import { PillButton } from "@/components/ui/Button";
import { AdminShell } from "@/components/portal/AdminShell";
import { ShipmentBoard } from "@/components/portal/ShipmentBoard";
import { requireStaff } from "@/lib/auth";
import { routes } from "@/lib/routes";
import { decorateBoard } from "@/lib/shipment-board";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Administrator · Shipments" };

export default async function AdminShipmentsPage() {
  await requireStaff(["administrator"]);
  const supabase = await createClient();
  const [{ data: rows }, { data: destinations }] = await Promise.all([
    supabase.from("shipment_board").select("*").order("last_activity_at", { ascending: false }),
    supabase.from("destinations").select("id, country, port"),
  ]);
  const board = rows ?? [];
  const vehicleIds = [...new Set(board.map((r) => r.vehicle_id))];
  const { data: vehicles } =
    vehicleIds.length > 0
      ? await supabase.from("vehicles").select("id, year, make, model").in("id", vehicleIds)
      : { data: [] };

  return (
    <AdminShell
      title="Shipment board"
      active="Shipments"
      actions={
        <PillButton href={routes.admin.shipmentNew} variant="dark" size="sm">
          New shipment
        </PillButton>
      }
    >
      <p className="mb-4 max-w-3xl text-sm text-slate">
        Operational records only. The platform records the checklist; licensed forwarders file the export. You cannot message customers from
        this screen.
      </p>
      <ShipmentBoard rows={decorateBoard(board, vehicles ?? [], destinations ?? [])} hrefFor={routes.admin.shipment} />
    </AdminShell>
  );
}
