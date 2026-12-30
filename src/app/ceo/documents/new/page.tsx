import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createOfficeDocument, startLinkedDocument } from "@/app/ceo/documents/actions";
import { OfficeHeading, OfficePanel } from "@/app/ceo/documents/chrome";
import { DocumentFields } from "@/app/ceo/documents/fields";
import { DocumentForm } from "@/app/ceo/documents/DocumentForm";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { commercialHandoff, fieldsForDocument } from "@/lib/documents/model";
import { loadDocumentCatalog, loadPicklists } from "@/lib/documents/queries";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · New document" };

function typeHint(workflow: string) {
  if (workflow === "link") return "Opens the existing workflow";
  if (workflow === "either") return "Create or upload";
  return "Create a PDF";
}

export default async function NewDocumentPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireStaff(["ceo"]);
  const { type: typeKey } = await searchParams;
  const supabase = await createClient();
  const { categories, types } = await loadDocumentCatalog(supabase);
  const selected = types.find((row) => row.key === typeKey) ?? null;
  if (typeKey && !selected) notFound();
  const creatable = types.filter((row) => row.workflow === "generated" || row.workflow === "either" || row.workflow === "link");
  const picks = selected ? await loadPicklists(supabase) : null;
  const handoff = selected ? commercialHandoff(selected.key) : null;

  return (
    <CeoShell title="New document" active="Documents" description="Choose a type. Commercial invoices, quotations, and receipts stay on their existing records.">
      {!selected ? (
        <div className="space-y-4">
          {categories.map((category) => {
            const rows = creatable.filter((row) => row.category_id === category.id);
            if (!rows.length) return null;
            return (
              <OfficePanel key={category.id} labelledBy={`category-${category.key}`}>
                <OfficeHeading id={`category-${category.key}`}>{category.label}</OfficeHeading>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {rows.map((row) => (
                    <li key={row.id}>
                      <Link href={`${routes.ceo.documentNew}?type=${row.key}`} className="block rounded-xl border border-[#e1e3e5] bg-white px-4 py-3 shadow-soft transition-colors hover:border-charcoal">
                        <span className="font-semibold">{row.label}</span>
                        <span className="mt-1 block text-xs text-slate">{typeHint(row.workflow)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </OfficePanel>
            );
          })}
          <p className="text-sm text-slate">
            Files you already have go through <Link href={routes.ceo.documentUpload} className="font-semibold text-charcoal underline-offset-4 hover:underline">Upload</Link>.
          </p>
        </div>
      ) : (
        <OfficePanel>
          <OfficeHeading>{selected.label}</OfficeHeading>
          <div className="mt-4">
            {handoff && picks ? (
              <DocumentForm action={startLinkedDocument} submitLabel={handoff === "quote" ? "Open quotation" : handoff === "invoice" ? "Open order" : "Open receipt"}>
                <input type="hidden" name="type_key" value={selected.key} />
                <p className="text-[13px] leading-5 text-slate">
                  {handoff === "quote" && "A quotation is created on the enquiry with the existing pricing rules."}
                  {handoff === "invoice" && "A commercial invoice is prepared on the order after the quotation is accepted. This does not create a second invoice."}
                  {handoff === "receipt" && "A receipt is available only after a cleared payment has been recorded. This does not mark a payment as received."}
                </p>
                {handoff === "quote" ? <DocumentFields fields={["enquiry"]} {...picks} /> : <DocumentFields fields={["order"]} {...picks} />}
              </DocumentForm>
            ) : picks ? (
              <DocumentForm action={createOfficeDocument} submitLabel="Save draft">
                <input type="hidden" name="type_id" value={selected.id} />
                <DocumentFields fields={fieldsForDocument(selected.layout_key, selected.workflow === "either" ? "generated" : selected.workflow)} {...picks} />
              </DocumentForm>
            ) : null}
          </div>
        </OfficePanel>
      )}
    </CeoShell>
  );
}
