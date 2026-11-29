import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { AdminShell } from "@/components/portal/AdminShell";
import { AddForwarderForm, CreateShipmentForm } from "@/components/portal/ShipmentForms";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Administrator · New shipment" };

export default async function NewShipmentPage() {
  await requireStaff(["administrator"]);
  const supabase = await createClient();
  const [{ data: vehicles }, { data: destinations }] = await Promise.all([
    supabase.from("vehicles").select("id, stock_number, year, make, model, status").order("updated_at", { ascending: false }),
    supabase.from("destinations").select("*").order("country").order("port"),
  ]);

  return (
    <AdminShell title="New shipment" active="Shipments">
      <p className="mb-4 max-w-3xl text-sm text-slate">
        Create a record for a vehicle that is moving. If the vehicle already has an open order, booking stays locked until that order
        is paid in full unless the CEO records an override.
      </p>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <Card className="p-6">
          <CreateShipmentForm
            vehicles={(vehicles ?? []).filter((v) => v.status !== "draft" && v.status !== "withdrawn")}
            destinations={destinations ?? []}
          />
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-base font-semibold">Forwarders</h2>
          <p className="mb-4 text-sm text-slate">TO CONFIGURE WITH RAPTORS. Add the forwarders the business actually uses.</p>
          <AddForwarderForm />
        </Card>
      </div>
    </AdminShell>
  );
}
