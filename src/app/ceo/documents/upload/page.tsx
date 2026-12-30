import type { Metadata } from "next";
import { OfficeHeading, OfficePanel } from "@/app/ceo/documents/chrome";
import { UploadDocumentForm } from "@/app/ceo/documents/forms";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { loadDocumentCatalog, loadPicklists } from "@/lib/documents/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Upload document" };

export default async function UploadDocumentPage() {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const [{ categories, types }, picks] = await Promise.all([loadDocumentCatalog(supabase), loadPicklists(supabase)]);
  const uploadable = types.filter((row) => row.workflow === "upload" || row.workflow === "either");
  return (
    <CeoShell title="Upload a document" active="Documents" description="PDF, Word, Excel, JPEG, and PNG files up to 10 MB. Files stay in private storage.">
      <OfficePanel labelledBy="upload-document-heading">
        <OfficeHeading id="upload-document-heading">File details</OfficeHeading>
        <p className="mt-2 text-[13px] leading-5 text-slate">Choose the classification, then attach the file. The original stays in private storage.</p>
        <div className="mt-4">
          <UploadDocumentForm
            categories={categories.map((category) => ({ id: category.id, label: category.label }))}
            types={uploadable.map((row) => ({ id: row.id, category_id: row.category_id, label: row.label }))}
            picks={picks}
          />
        </div>
      </OfficePanel>
    </CeoShell>
  );
}
