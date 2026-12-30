import type { Metadata } from "next";
import { OfficeHeading, OfficePanel } from "@/app/ceo/documents/chrome";
import { TemplateForm } from "@/app/ceo/documents/forms";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Document templates" };

export default async function DocumentTemplatesPage() {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { data: templates, error } = await supabase.from("document_templates").select("*").order("layout_key");
  if (error) throw new Error(error.message);
  return (
    <CeoShell title="Document templates" active="Templates" description="Template changes apply to documents issued after the change. Issued PDFs keep the wording stored on their version.">
      <div className="space-y-4">
        {(templates ?? []).map((template) => (
          <OfficePanel key={template.id} labelledBy={`template-${template.id}`}>
            <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate">{template.layout_key}</p>
            <OfficeHeading id={`template-${template.id}`} className="mt-2">{template.name}</OfficeHeading>
            {template.layout_key === "quotation" || template.layout_key === "invoice" || template.layout_key === "receipt" ? (
              <p className="mt-2 text-[13px] leading-5 text-slate">The live quotation, invoice, and receipt PDFs stay on their existing layouts and the stored financial records. These notes do not calculate prices.</p>
            ) : (
              <p className="mt-2 text-[13px] leading-5 text-slate">Wording saved here is used the next time this layout is issued.</p>
            )}
            <div className="mt-4">
              <TemplateForm
                template={{
                  id: template.id,
                  name: template.name,
                  closing: template.closing ?? "",
                  signatoryName: template.signatory_name ?? "",
                  signatoryTitle: template.signatory_title ?? "",
                  terms: template.terms ?? "",
                }}
              />
            </div>
          </OfficePanel>
        ))}
      </div>
    </CeoShell>
  );
}
