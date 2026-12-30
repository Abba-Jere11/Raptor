import type { Metadata } from "next";
import Link from "next/link";
import { DocumentPageActions, OfficeEmpty } from "@/app/ceo/documents/chrome";
import { StatusChip } from "@/components/ui/Chip";
import { SearchBox, Select } from "@/components/ui/Field";
import { DataTable } from "@/components/ui/Table";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import { DOCUMENT_STATUS_LABEL, isDocumentStatus } from "@/lib/documents/model";
import { loadDocumentLibrary } from "@/lib/documents/queries";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Document library" };

const CATEGORIES = [
  ["", "All categories"],
  ["commercial", "Commercial"],
  ["vehicle", "Vehicle"],
  ["shipping", "Shipping & export"],
  ["customer", "Customer"],
  ["acquisition", "Acquisition & supplier"],
  ["general", "General business"],
  ["letters", "Letters"],
] as const;

export default async function DocumentLibraryPage({ searchParams }: { searchParams: Promise<{ category?: string; status?: string; q?: string; sort?: string; type?: string }> }) {
  await requireStaff(["ceo"]);
  const filters = await searchParams;
  const supabase = await createClient();
  const rows = await loadDocumentLibrary(supabase, {
    category: filters.category,
    status: filters.status,
    type: filters.type,
    query: filters.q,
    sort: filters.sort,
  });
  const activeByCategory: Record<string, string> = {
    commercial: "Commercial Documents",
    vehicle: "Vehicle Documents",
    shipping: "Shipping & Export",
    customer: "Customer Documents",
    acquisition: "Acquisition & Supplier Documents",
    general: "General Business Documents",
    letters: "Letters",
  };
  const active = filters.category ? activeByCategory[filters.category] ?? "All Documents" : "All Documents";
  const createHref = filters.category === "letters" ? `${routes.ceo.documentNew}?type=custom_letter` : routes.ceo.documentNew;
  return (
    <CeoShell
      title={filters.category === "letters" ? "Letters" : "All documents"}
      active={active}
      description="Search the office register, including quotations, invoices, receipts, and stored files."
      actions={<DocumentPageActions createHref={createHref} uploadHref={routes.ceo.documentUpload} />}
    >
      <form method="get" className="mb-4 grid gap-3 md:grid-cols-5">
        <SearchBox name="q" label="Search documents" defaultValue={filters.q ?? ""} placeholder="Title, reference, customer, vehicle" className="md:col-span-2" />
        <Select name="category" defaultValue={filters.category ?? ""} aria-label="Category">
          {CATEGORIES.map(([value, label]) => <option key={value || "all"} value={value}>{label}</option>)}
        </Select>
        <Select name="status" defaultValue={filters.status ?? ""} aria-label="Status">
          <option value="">Any status</option>
          {Object.entries(DOCUMENT_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          <option value="previewed">Previewed</option>
          <option value="declined">Declined</option>
        </Select>
        <Select name="sort" defaultValue={filters.sort ?? "newest"} aria-label="Sort">
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="reference">Reference</option>
        </Select>
        <button type="submit" className="inline-flex h-11 items-center justify-center rounded-full border border-silver bg-white px-5 text-sm font-semibold text-charcoal hover:border-charcoal md:col-span-5 md:w-fit">
          Apply
        </button>
      </form>
      {rows.length === 0 ? (
        <OfficeEmpty title="No documents match" detail="Try another category, status, or search." />
      ) : (
        <DataTable
          caption="Documents"
          rowKey={(row) => `${row.href}-${row.id}`}
          rows={rows}
          columns={[
            { key: "title", header: "Document", render: (row) => <Link href={row.href} className="font-semibold hover:underline">{row.title}</Link> },
            { key: "ref", header: "Reference", render: (row) => <span className="font-mono text-xs">{row.reference ?? "—"}</span> },
            { key: "type", header: "Type", render: (row) => row.typeLabel },
            { key: "who", header: "Customer / vehicle", render: (row) => [row.customerName, row.vehicleLabel].filter(Boolean).join(" · ") || "—" },
            { key: "status", header: "Status", render: (row) => <StatusChip status={isDocumentStatus(row.status) ? DOCUMENT_STATUS_LABEL[row.status] : row.status} /> },
          ]}
        />
      )}
    </CeoShell>
  );
}
