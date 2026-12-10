import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VehicleForm } from "@/app/admin/vehicles/VehicleForm";
import { CeoShell } from "@/components/portal/CeoShell";
import { Card } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/Chip";
import { requireStaff } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/permissions";
import { routes } from "@/lib/routes";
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

  return (
    <CeoShell title={`${vehicle.stock_number} · ${vehicle.year} ${vehicle.make} ${vehicle.model}`} active="Vehicles" role={staff.role}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <StatusChip status={STATUS_LABEL[vehicle.status] ?? vehicle.status} />
        {vehicle.is_mock && <span className="text-xs font-semibold text-slate">MOCK DATA</span>}
      </div>
      {canEdit ? (
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Card className="p-5 md:p-6">
            <h2 className="font-display text-lg font-semibold">Listing</h2>
            <p className="mb-4 text-sm text-slate">Edit vehicle information, then continue to Photos &amp; Media when you are ready.</p>
            <VehicleForm vehicle={vehicle} references={references} backHref="/ceo/vehicles" continueToPhotos />
          </Card>
          <Card className="p-5">
            <h2 className="font-display text-lg font-semibold">Details</h2>
            <Link href={routes.ceo.vehicleMedia(vehicle.id)} className="mt-3 inline-block text-sm font-semibold text-crimson hover:underline">
              Manage Photos &amp; Media
            </Link>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="eyebrow">Stock</dt>
                <dd className="font-mono">{vehicle.stock_number}</dd>
              </div>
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
        </div>
      ) : (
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
      )}
      {!canEdit && (
        <p className="mt-6 text-sm text-slate">Photos and documents are limited to the CEO and the Administrator.</p>
      )}
    </CeoShell>
  );
}
