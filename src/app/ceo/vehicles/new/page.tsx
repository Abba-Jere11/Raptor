import type { Metadata } from "next";
import { VehicleForm } from "@/app/admin/vehicles/VehicleForm";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { loadActiveReferences } from "@/lib/reference-queries";

export const metadata: Metadata = { title: "CEO · New vehicle" };

export default async function CeoNewVehiclePage() {
  const { staff } = await requireStaff(["ceo"]);
  const references = await loadActiveReferences(["make", "body", "fuel", "transmission", "drivetrain", "condition"]);
  return (
    <CeoShell title="" active="Vehicles" role={staff.role}>
      <VehicleForm references={references} backHref="/ceo/vehicles" visualReference continueToPhotos />
    </CeoShell>
  );
}
