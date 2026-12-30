import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPageActions, OfficeEmpty, OfficeHeading, OfficePanel } from "@/app/ceo/documents/chrome";
import { StatusChip } from "@/components/ui/Chip";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { DOCUMENT_STATUS_LABEL, isDocumentStatus } from "@/lib/documents/model";
import { loadDocumentOverview } from "@/lib/documents/queries";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Documents" };

function shortDateTime(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function statusLabel(status: string) {
  return isDocumentStatus(status) ? DOCUMENT_STATUS_LABEL[status] : status;
}

export default async function DocumentsOverviewPage() {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const overview = await loadDocumentOverview(supabase);
  const figures = [
    { label: "Documents", value: overview.total, footnote: "Office records, including quotations and files", href: routes.ceo.documentsLibrary },
    { label: "Awaiting approval", value: overview.awaitingApproval, footnote: "Drafts waiting on a decision", href: `${routes.ceo.documentsLibrary}?status=pending_approval` },
    { label: "Expiring soon", value: overview.expiring.length, footnote: "Within the next 30 days", href: routes.ceo.documentsLibrary },
  ];
  return (
    <CeoShell
      title="Documents"
      description="Quotations, invoices, receipts, letters, and stored files in one office."
      active="Documents Overview"
      actions={<DocumentPageActions createHref={routes.ceo.documentNew} uploadHref={routes.ceo.documentUpload} />}
    >
      <div className="space-y-4">
        <section aria-label="Document figures" className="grid gap-3 sm:grid-cols-3">
          {figures.map((figure) => (
            <Link key={figure.label} href={figure.href} className="flex min-h-[108px] flex-col justify-center rounded-xl border border-[#e1e3e5] bg-white px-3.5 py-3 shadow-soft transition-colors hover:border-[#b7bcc2]">
              <span className="font-serif text-3xl font-semibold leading-none tabular-nums">{figure.value.toLocaleString("en-US")}</span>
              <span className="mt-1.5 block text-[12px] font-medium">{figure.label}</span>
              <span className="mt-0.5 block text-[9px] text-slate">{figure.footnote}</span>
            </Link>
          ))}
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <OfficePanel labelledBy="recent-documents-heading">
            <OfficeHeading id="recent-documents-heading">Recent documents</OfficeHeading>
            {overview.recent.length === 0 ? (
              <div className="mt-3">
                <OfficeEmpty title="No documents yet" detail="Create a letter or upload a file to start the office." />
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-platinum">
                {overview.recent.map((item) => (
                  <li key={`${item.href}-${item.id}`}>
                    <Link href={item.href} className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#fafafa]">
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-semibold">{item.title}</span>
                        <span className="block truncate font-mono text-[10px] text-slate">{item.reference ?? item.typeLabel}</span>
                      </span>
                      <StatusChip status={statusLabel(item.status)} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </OfficePanel>

          <div className="space-y-4">
            <OfficePanel labelledBy="expiring-documents-heading">
              <OfficeHeading id="expiring-documents-heading">Expiring</OfficeHeading>
              {overview.expiring.length === 0 ? (
                <div className="mt-3">
                  <OfficeEmpty title="Nothing expiring" detail="No document expires in the next 30 days." />
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-platinum">
                  {overview.expiring.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#fafafa]">
                        <span className="min-w-0 truncate text-[11px] font-semibold">{item.label}</span>
                        <time className="shrink-0 text-[10px] text-slate">{item.when}</time>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </OfficePanel>

            <OfficePanel labelledBy="document-activity-heading">
              <OfficeHeading id="document-activity-heading">Recent activity</OfficeHeading>
              {overview.activity.length === 0 ? (
                <div className="mt-3">
                  <OfficeEmpty title="No document activity" detail="Activity will appear here as records are opened and issued." />
                </div>
              ) : (
                <ul className="mt-3 divide-y divide-platinum">
                  {overview.activity.map((entry) => (
                    <li key={entry.id}>
                      <Link href={routes.ceo.document(entry.document_id)} className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#fafafa]">
                        <span className="text-[11px] font-semibold capitalize">{entry.action.replaceAll("_", " ")}</span>
                        <time className="shrink-0 text-[10px] text-slate">{shortDateTime(entry.at)}</time>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </OfficePanel>
          </div>
        </div>
      </div>
    </CeoShell>
  );
}
