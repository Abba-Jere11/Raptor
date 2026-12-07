import type { Metadata } from "next";
import { CeoShell } from "@/components/portal/CeoShell";
import { ReferenceManager } from "@/components/portal/ReferenceManager";
import { requireStaff } from "@/lib/auth";
import { loadReferenceValues } from "@/lib/reference-queries";

export const metadata: Metadata = { title: "CEO · Reference data" };

export default async function CeoReferencesPage() {
  const { staff } = await requireStaff(["ceo"]);
  const values = await loadReferenceValues();
  return (
    <CeoShell title="Reference data" active="Reference data" role={staff.role}>
      <ReferenceManager values={values} />
    </CeoShell>
  );
}
