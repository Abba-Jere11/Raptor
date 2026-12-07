import type { Metadata } from "next";
import { VehicleForm } from "@/app/admin/vehicles/VehicleForm";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { loadActiveReferences } from "@/lib/reference-queries";

export const metadata: Metadata = { title: "CEO · New vehicle" };

export default async function CeoNewVehiclePage() {
  const { staff } = await requireStaff(["ceo"]);
  const references = await loadActiveReferences(["make", "body", "fuel", "transmission", "drivetrain"]);
  return (
    <CeoShell title="New vehicle listing" active="Vehicles" role={staff.role}>
      <p className="mb-6 max-w-2xl text-sm text-slate">Creates an Available listing on the public website. Unlist later to hide it without deleting the record.</p>
      <VehicleForm references={references} />
    </CeoShell>
  );
}
