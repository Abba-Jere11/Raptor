import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusActions } from "@/app/admin/vehicles/VehicleForm";
import { VehicleMediaPanel } from "@/components/media/VehicleMediaPanel";
import { CeoShell } from "@/components/portal/CeoShell";
import { Card } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/Chip";
import { requireStaff } from "@/lib/auth";
import { muxConfigured } from "@/lib/media/mux";
import { STATUS_LABEL } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Vehicle Photos & Media" };

export default async function CeoVehicleMediaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { staff } = await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { data: vehicle, error: vehicleError } = await supabase.from("vehicles").select("*").eq("id", id).maybeSingle();
  if (vehicleError) throw new Error(`Could not load vehicle: ${vehicleError.message}`);
  if (!vehicle) notFound();

  const { data: media, error: mediaError } = await supabase.from("vehicle_media")
    .select("*").eq("vehicle_id", id).order("sort_order");
  if (mediaError) throw new Error(`Could not load vehicle media: ${mediaError.message}`);

  return (
    <CeoShell title={`${vehicle.stock_number} · Photos & Media`} active="Vehicles" role={staff.role}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={routes.ceo.vehicle(id)} className="text-sm font-semibold text-crimson hover:underline">
          ← Back to vehicle information
        </Link>
        <StatusChip status={STATUS_LABEL[vehicle.status] ?? vehicle.status} />
      </div>
      <Card className="p-5 md:p-6">
        <h1 className="font-display text-xl font-semibold">Photos &amp; Media</h1>
        <p className="mt-1 text-sm text-slate">
          Manage this vehicle&apos;s photos, 360° sequence, documents and video. Changes are saved as you make them.
        </p>
        <VehicleMediaPanel
          vehicleId={vehicle.id}
          media={media ?? []}
          muxReady={muxConfigured()}
          locked={vehicle.status === "submitted" || vehicle.status === "sold"}
        />
      </Card>
      <Card className="mt-6 p-5 md:p-6">
        <h2 className="font-display text-lg font-semibold">Publishing</h2>
        <p className="mb-4 mt-1 text-sm text-slate">Publish or unlist this vehicle using its existing visibility rules.</p>
        <StatusActions id={vehicle.id} status={vehicle.status} ceoLabels />
      </Card>
    </CeoShell>
  );
}
