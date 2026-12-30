import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VehicleForm } from "@/app/admin/vehicles/VehicleForm";
import { CeoShell } from "@/components/portal/CeoShell";
import { Card } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/Chip";
import { requireStaff } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { loadActiveReferences } from "@/lib/reference-queries";

export const metadata: Metadata = { title: "CEO · Vehicle" };

export default async function CeoVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { staff } = await requireStaff(["ceo", "sales", "finance"]);
  const supabase = await createClient();
  const { data: vehicle, error: vehicleError } = await supabase.from("vehicles").select("*").eq("id", id).maybeSingle();
  if (vehicleError) throw new Error(`Could not load vehicle: ${vehicleError.message}`);
  if (!vehicle) notFound();
  const canEdit = staff.role === "ceo";
  const references = canEdit ? await loadActiveReferences(["make", "body", "fuel", "transmission", "drivetrain", "condition"]) : [];

  if (canEdit) {
    return (
      <CeoShell title="" active="Vehicles" role={staff.role}>
        <VehicleForm
          vehicle={vehicle}
          references={references}
          backHref="/ceo/vehicles"
          visualReference
          continueToPhotos
          role="ceo"
        />
      </CeoShell>
    );
  }

  return (
    <CeoShell title={`${vehicle.stock_number} · ${vehicle.year} ${vehicle.make} ${vehicle.model}`} active="Vehicles" role={staff.role}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <StatusChip status={STATUS_LABEL[vehicle.status] ?? vehicle.status} />
        {vehicle.is_mock && <span className="text-xs font-semibold text-slate">MOCK DATA</span>}
      </div>
      <Card className="p-5">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {vehicle.vin && (
            <div>
              <dt className="eyebrow">VIN</dt>
              <dd className="font-mono">{vehicle.vin}</dd>
            </div>
          )}
          <div>
            <dt className="eyebrow">Location</dt>
            <dd>{vehicle.location ?? "—"}</dd>
          </div>
        </dl>
      </Card>
      <p className="mt-6 text-sm text-slate">Photos and documents are limited to the CEO and the Administrator.</p>
    </CeoShell>
  );
}
