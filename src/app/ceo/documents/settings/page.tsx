import type { Metadata } from "next";
import { OfficeHeading, OfficePanel } from "@/app/ceo/documents/chrome";
import { AddDocumentTypeForm, LetterheadForm } from "@/app/ceo/documents/forms";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { resolveLetterhead } from "@/lib/documents/model";
import { loadDocumentCatalog } from "@/lib/documents/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Document settings" };

export default async function DocumentSettingsPage() {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const [{ data: settings, error }, catalog] = await Promise.all([
    supabase.from("site_settings").select("*").eq("singleton", true).maybeSingle(),
    loadDocumentCatalog(supabase),
  ]);
  if (error) throw new Error(error.message);
  const letterhead = resolveLetterhead(settings);
  return (
    <CeoShell title="Document settings" active="Document Settings" description="Letterhead is read from company settings, with the public Raptors details as a fallback. Issued documents keep the letterhead they were generated with.">
      <div className="grid gap-4 lg:grid-cols-2">
        <OfficePanel labelledBy="letterhead-heading">
          <OfficeHeading id="letterhead-heading">Letterhead</OfficeHeading>
          <p className="mt-2 text-[13px] leading-5 text-slate">These details print on documents issued after you save. Issued files keep the letterhead they were generated with.</p>
          <div className="mt-4">
            <LetterheadForm
              values={{
                legalName: settings?.legal_name ?? letterhead.legalName,
                phone: settings?.phone_display ?? letterhead.phone,
                email: settings?.public_email ?? letterhead.email,
                website: settings?.website_url ?? letterhead.website,
                licence: settings?.licence ?? "",
                businessAddress: settings?.business_address ?? letterhead.businessAddress,
                correspondenceAddress: settings?.correspondence_address ?? letterhead.correspondenceAddress,
              }}
            />
          </div>
        </OfficePanel>
        <OfficePanel labelledBy="add-type-heading">
          <OfficeHeading id="add-type-heading">Add a document type</OfficeHeading>
          <p className="mt-2 text-[13px] leading-5 text-slate">New classifications use an existing layout, or stay upload-only. A brand-new PDF layout still needs an application change.</p>
          <div className="mt-4">
            <AddDocumentTypeForm categories={catalog.categories.map((category) => ({ id: category.id, label: category.label }))} />
          </div>
        </OfficePanel>
      </div>
    </CeoShell>
  );
}
