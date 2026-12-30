import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OfficeEmpty, OfficeHeading, OfficePanel } from "@/app/ceo/documents/chrome";
import {
  DeleteDraftForm,
  DocumentDraftForm,
  DocumentStatusForms,
  IssueDocumentForm,
  ReplaceFileForm,
  StartRevisionForm,
} from "@/app/ceo/documents/forms";
import { StatusChip } from "@/components/ui/Chip";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { previewKind } from "@/lib/documents/files";
import { DOCUMENT_STATUS_LABEL, allowedTransitions, fieldsForDocument, isDocumentStatus, type LetterBody } from "@/lib/documents/model";
import { loadOfficeDocument, loadPicklists } from "@/lib/documents/queries";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Document" };

function shortDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-platinum py-2 last:border-0">
      <dt className="text-[11px] text-slate">{label}</dt>
      <dd className="text-right text-[11px]">{value}</dd>
    </div>
  );
}

export default async function DocumentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { staff } = await requireStaff(["ceo"]);
  const { id } = await params;
  const supabase = await createClient();
  const loaded = await loadOfficeDocument(supabase, id);
  if (!loaded?.type || !loaded.category) notFound();
  const { document, type, category, versions, activity } = loaded;
  await supabase.from("document_activity").insert({
    actor_id: staff.id,
    action: "opened",
    document_id: document.id,
    version_id: document.current_version_id,
    detail: {},
  });
  const current = versions.find((version) => version.id === document.current_version_id) ?? null;
  const draft = versions.find((version) => version.id === document.draft_version_id) ?? null;
  const letter = (draft?.body_snapshot ?? current?.body_snapshot ?? {}) as Partial<LetterBody>;
  const picks = document.status === "draft" || draft ? await loadPicklists(supabase) : null;
  const transitions = allowedTransitions(document.status, document.origin).filter((status) => status !== "issued");
  const previewMime = current?.mime_type ?? "";
  const preview = previewMime ? previewKind(previewMime) : type.layout_key ? "pdf" : "download";
  const fileHref = `/api/ceo/documents/${document.id}`;
  const previewHref = draft && document.origin === "generated" ? `${routes.ceo.documentPdf(document.id)}?draft=1` : routes.ceo.documentPdf(document.id);

  return (
    <CeoShell title={document.title} description={`${category.label} · ${type.label}`} active="Documents">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <StatusChip status={isDocumentStatus(document.status) ? DOCUMENT_STATUS_LABEL[document.status] : document.status} />
        <span className="font-mono text-sm">{document.reference ?? "Draft"}</span>
        {current?.storage_path ? <a href={`${fileHref}?download=1`} className="text-sm font-semibold underline-offset-4 hover:underline">Download</a> : null}
        {document.status === "issued" || document.status === "sent" || document.status === "available" ? (
          <Link href={`${routes.ceo.mail}?compose=1&document=${document.id}`} className="text-sm font-semibold underline-offset-4 hover:underline">Send by email</Link>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
        <OfficePanel className="overflow-hidden p-0">
          {preview === "pdf" && (current?.mime_type === "application/pdf" || document.origin === "generated") ? (
            <iframe title="Document preview" src={previewHref} className="h-[48rem] w-full bg-white" />
          ) : preview === "image" && current?.storage_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fileHref} alt={document.title} className="max-h-[48rem] w-full object-contain" />
          ) : (
            <div className="p-5">
              <OfficeEmpty title="Download to open" detail="Word and Excel files are not previewed in the browser." />
            </div>
          )}
        </OfficePanel>
        <div className="space-y-4">
          <OfficePanel labelledBy="document-details-heading">
            <OfficeHeading id="document-details-heading">Details</OfficeHeading>
            <dl className="mt-3">
              <Row label="Created" value={shortDateTime(document.created_at)} />
              <Row label="Updated" value={shortDateTime(document.updated_at)} />
              <Row label="Issue date" value={document.issue_date ?? "—"} />
              <Row label="Expiry" value={document.expiry_date ?? "—"} />
              <Row label="Description" value={document.description ?? "—"} />
              <Row label="Internal notes" value={document.internal_notes ?? "—"} />
            </dl>
          </OfficePanel>

          {draft && picks ? (
            <OfficePanel labelledBy="document-draft-heading">
              <OfficeHeading id="document-draft-heading">Draft</OfficeHeading>
              <div className="mt-4">
                <DocumentDraftForm
                  id={document.id}
                  fields={fieldsForDocument(type.layout_key, document.origin === "upload" ? "upload" : "generated")}
                  picks={picks}
                  defaults={{
                    title: document.title,
                    description: document.description,
                    notes: document.internal_notes,
                    issue_date: document.issue_date,
                    expiry_date: document.expiry_date,
                    customer: document.customer_id,
                    vehicle: document.vehicle_id,
                    enquiry: document.enquiry_id,
                    quote: document.quote_id,
                    order: document.order_id,
                    payment: document.payment_id,
                    shipment: document.shipment_id,
                    recipient_name: letter.recipientName,
                    recipient_address: letter.recipientAddress,
                    subject: letter.subject,
                    body: letter.bodyText,
                    signatory_name: letter.signatoryName,
                    signatory_title: letter.signatoryTitle,
                  }}
                />
              </div>
            </OfficePanel>
          ) : null}

          {document.origin === "generated" && document.status === "approved" ? (
            <OfficePanel labelledBy="issue-pdf-heading">
              <OfficeHeading id="issue-pdf-heading">Issue</OfficeHeading>
              <p className="mt-2 text-[13px] leading-5 text-slate">Issuing stores a PDF. It does not replace an earlier issued version.</p>
              <div className="mt-4">
                <IssueDocumentForm id={document.id} label="Issue PDF" />
              </div>
            </OfficePanel>
          ) : null}
          {document.origin === "generated" && draft && document.status !== "approved" && document.status !== "draft" ? (
            <OfficePanel>
              <IssueDocumentForm id={document.id} label="Issue new version" reason="required" />
            </OfficePanel>
          ) : null}
          {document.origin === "generated" && !draft && current?.status === "issued" ? (
            <OfficePanel labelledBy="revision-heading">
              <OfficeHeading id="revision-heading">New version</OfficeHeading>
              <div className="mt-4">
                <StartRevisionForm id={document.id} />
              </div>
            </OfficePanel>
          ) : null}
          {document.origin === "upload" && document.status !== "archived" ? (
            <OfficePanel labelledBy="replace-file-heading">
              <OfficeHeading id="replace-file-heading">Replace file</OfficeHeading>
              <p className="mt-2 text-[13px] leading-5 text-slate">The previous file stays on its version. This stores a new one.</p>
              <div className="mt-4">
                <ReplaceFileForm id={document.id} />
              </div>
            </OfficePanel>
          ) : null}

          <DocumentStatusForms id={document.id} transitions={transitions} />
          {document.status === "draft" ? <DeleteDraftForm id={document.id} /> : null}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <OfficePanel labelledBy="versions-heading">
          <OfficeHeading id="versions-heading">Versions</OfficeHeading>
          <ol className="mt-3 space-y-2">
            {versions.map((version) => (
              <li key={version.id} className="rounded-lg border border-[#e1e3e5] px-4 py-3">
                <span className="text-[11px] font-semibold">Version {version.version_number}</span>
                <span className="ml-2 text-[10px] text-slate">{version.status}</span>
                {version.change_reason ? <p className="mt-1 text-xs text-slate">{version.change_reason}</p> : null}
                <p className="text-[10px] text-slate">{shortDateTime(version.created_at)}</p>
              </li>
            ))}
          </ol>
        </OfficePanel>
        <OfficePanel labelledBy="activity-heading">
          <OfficeHeading id="activity-heading">Activity</OfficeHeading>
          {activity.length === 0 ? (
            <div className="mt-3">
              <OfficeEmpty title="No activity yet" detail="Opens, edits, and issued versions will be listed here." />
            </div>
          ) : (
            <ol className="mt-3 divide-y divide-platinum">
              {activity.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[11px] font-semibold capitalize">{entry.action.replaceAll("_", " ")}</span>
                  <time className="shrink-0 text-[10px] text-slate">{shortDateTime(entry.at)}</time>
                </li>
              ))}
            </ol>
          )}
        </OfficePanel>
      </div>
    </CeoShell>
  );
}
