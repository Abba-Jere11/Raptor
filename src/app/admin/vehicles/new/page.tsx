import type { Metadata } from "next";
import { AdminShell } from "@/components/portal/AdminShell";
import { VehicleForm } from "@/app/admin/vehicles/VehicleForm";
import { loadActiveReferences } from "@/lib/reference-queries";

export const metadata: Metadata = { title: "Administrator · New vehicle" };

export default async function NewVehiclePage() {
  const references = await loadActiveReferences(["make", "body", "fuel", "transmission", "drivetrain", "condition"]);
  return (
    <AdminShell title="New vehicle listing" active="Vehicle records">
      <p className="mb-6 max-w-2xl text-sm text-slate">Save an incomplete listing as a draft, or publish a complete listing to the public website. You can unlist it later without deleting photos or history.</p>
      <VehicleForm references={references} />
    </AdminShell>
  );
}
