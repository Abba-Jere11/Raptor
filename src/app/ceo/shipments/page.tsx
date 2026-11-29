import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { CeoShell } from "@/components/portal/CeoShell";
import { exceptionRows, ShipmentBoard, ShipmentFlags } from "@/components/portal/ShipmentBoard";
import { requireStaff } from "@/lib/auth";
import { routes } from "@/lib/routes";
import { decorateBoard } from "@/lib/shipment-board";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Shipments" };

export default async function CeoShipmentsPage() {
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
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
  const decorated = decorateBoard(board, vehicles ?? [], destinations ?? []);
  const exceptions = exceptionRows(decorated);

  return (
    <CeoShell title="Shipments" active="Shipments" role={staff.role}>
      <p className="mb-4 max-w-3xl text-sm text-slate">
        Every stage, every 72-hour cut-off and every stale file. The Administrator keeps the records. Customer-facing tracking waits for
        Milestone 7B.
      </p>
      {exceptions.length > 0 && (
        <Card className="mb-6 p-5">
          <h2 className="font-display text-base font-semibold">Exceptions</h2>
          <ul className="mt-3 divide-y divide-platinum">
            {exceptions.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link href={routes.ceo.shipment(row.id)} className="font-mono text-sm font-semibold hover:underline">
                  {row.reference}
                </Link>
                <span className="text-sm text-slate">{row.vehicleLabel}</span>
                <ShipmentFlags row={row} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <ShipmentBoard rows={decorated} hrefFor={routes.ceo.shipment} empty="No shipments yet. The Administrator creates the operational record." />
    </CeoShell>
  );
}
