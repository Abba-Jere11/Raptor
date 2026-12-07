import type { Metadata } from "next";
import { AdminShell } from "@/components/portal/AdminShell";
import { ReferenceManager } from "@/components/portal/ReferenceManager";
import { requireStaff } from "@/lib/auth";
import { loadReferenceValues } from "@/lib/reference-queries";

export const metadata: Metadata = { title: "Administrator · Reference data" };

export default async function AdminReferencesPage() {
  await requireStaff(["administrator"]);
  const values = await loadReferenceValues();
  return (
    <AdminShell title="Reference data" active="Reference data">
      <ReferenceManager values={values} />
    </AdminShell>
  );
}
