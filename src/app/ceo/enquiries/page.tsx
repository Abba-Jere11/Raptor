import type { Metadata } from "next";
import Link from "next/link";
import { Chip, StatusChip } from "@/components/ui/Chip";
import { Card } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/Table";
import { SearchBox, Select, TextInput } from "@/components/ui/Field";
import { CeoShell } from "@/components/portal/CeoShell";
import { requireStaff } from "@/lib/auth";
import type { Customer, Enquiry, EnquiryStatus, SourcingDetails, Vehicle } from "@/lib/db/types";
import { formatDate } from "@/lib/format";
import { ENQUIRY_KIND_LABEL, ENQUIRY_STATUS_LABEL, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/cn";
import { ENQUIRY_CATEGORY_LABEL, enquiryCategory, enquiryMatchesCategory, isEnquiryCategory, SOURCING_FIELDS } from "@/lib/enquiries";

export const metadata: Metadata = { title: "CEO · Enquiries" };

const OPEN: EnquiryStatus[] = ["new", "contacted", "quoted", "negotiating"];

export default async function EnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; owner?: string; kind?: string; category?: string; from?: string }>;
}) {
  const { staff } = await requireStaff(["ceo", "sales"]);
  const params = await searchParams;
  const filter = params.status ?? "open";
  const search = (params.q ?? "").trim().toLowerCase();
  const ownerFilter = params.owner ?? "";
  const kindFilter = params.kind ?? "";
  const categoryFilter = isEnquiryCategory(params.category)
    ? params.category
    : null;
  const fromFilter = params.from ?? "";
  const supabase = await createClient();
  const fromTime = fromFilter ? Date.parse(`${fromFilter}T00:00:00.000Z`) : null;
  if (fromFilter && (!/^\d{4}-\d{2}-\d{2}$/.test(fromFilter) || !Number.isFinite(fromTime))) {
    throw new Error("Choose a valid received-from date.");
  }

  const { data: people, error: peopleError } = await supabase.from("staff_users").select("id, name, role, status");
  if (peopleError) throw new Error(`Could not load enquiry owners: ${peopleError.message}`);
  const allEnquiries: Enquiry[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from("enquiries").select("*")
      .order("created_at", { ascending: false }).order("id").range(offset, offset + 999);
    if (error) throw new Error(`Could not load enquiries: ${error.message}`);
    allEnquiries.push(...data);
    if (data.length < 1000) break;
  }

  const summaryRows = categoryFilter ? allEnquiries.filter((row) => enquiryMatchesCategory(row, categoryFilter)) : allEnquiries;
  const total = summaryRows.length;
  const newCount = summaryRows.filter((row) => row.status === "new").length;
  const awaiting = summaryRows.filter((row) => !row.first_response_at && !["won", "lost", "spam"].includes(row.status)).length;
  const contacted = summaryRows.filter((row) => row.status === "contacted").length;

  const baseRows = allEnquiries.filter((row) =>
    (filter === "open" ? OPEN.includes(row.status) : !(filter in ENQUIRY_STATUS_LABEL) || row.status === filter) &&
    (!ownerFilter || (ownerFilter === "unassigned" ? row.assigned_to === null : row.assigned_to === ownerFilter)) &&
    (!(kindFilter in ENQUIRY_KIND_LABEL) || row.kind === kindFilter) &&
    (!categoryFilter || enquiryMatchesCategory(row, categoryFilter)) &&
    (fromTime === null || Date.parse(row.created_at) >= fromTime));

  const customerIds = [...new Set(baseRows.map((row) => row.customer_id))];
  const vehicleIds = [...new Set(baseRows.map((row) => row.vehicle_id).filter((id): id is string => Boolean(id)))];
  const customers: Pick<Customer, "id" | "name" | "email" | "country">[] = [];
  const vehicles: Pick<Vehicle, "id" | "year" | "make" | "model" | "trim" | "stock_number">[] = [];
  const sourcing: (SourcingDetails & { enquiry_id: string })[] = [];
  const sourcingIds = baseRows.filter((row) => enquiryCategory(row) === "sourcing").map((row) => row.id);
  for (let offset = 0; offset < Math.max(customerIds.length, vehicleIds.length, sourcingIds.length); offset += 100) {
    const [customerResult, vehicleResult, sourcingResult] = await Promise.all([
      customerIds.slice(offset, offset + 100).length ? supabase.from("customers").select("id, name, email, country").in("id", customerIds.slice(offset, offset + 100)) : Promise.resolve({ data: [], error: null }),
      vehicleIds.slice(offset, offset + 100).length ? supabase.from("vehicles").select("id, year, make, model, trim, stock_number").in("id", vehicleIds.slice(offset, offset + 100)) : Promise.resolve({ data: [], error: null }),
      sourcingIds.slice(offset, offset + 100).length ? supabase.from("enquiry_sourcing_details").select("*").in("enquiry_id", sourcingIds.slice(offset, offset + 100)) : Promise.resolve({ data: [], error: null }),
    ]);
    if (customerResult.error || vehicleResult.error || sourcingResult.error) throw new Error("Could not load enquiry details for the inbox.");
    customers.push(...customerResult.data);
    vehicles.push(...vehicleResult.data);
    sourcing.push(...sourcingResult.data);
  }
  const customerById = new Map(customers.map((customer) => [customer.id, customer]));
  const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const staffById = new Map((people ?? []).map((person) => [person.id, person.name]));
  const sourcingById = new Map(sourcing.map((detail) => [detail.enquiry_id, detail]));

  const rows = search
    ? baseRows.filter((row) => {
        const customer = customerById.get(row.customer_id);
        const vehicle = row.vehicle_id ? vehicleById.get(row.vehicle_id) : null;
        const sourcing = sourcingById.get(row.id);
        const haystack = [customer?.name, customer?.email, row.reference, vehicle ? vehicleTitle(vehicle) : null, vehicle?.stock_number,
          row.vehicle_snapshot, row.vehicle_stock_snapshot, row.subject, row.message,
          ...(sourcing ? SOURCING_FIELDS.map(([key]) => sourcing[key]) : [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(search);
      })
    : baseRows;

  const tabs = [{ value: "open", label: "Open" }, { value: "all", label: "All" }, ...Object.entries(ENQUIRY_STATUS_LABEL).map(([value, label]) => ({ value, label }))];
  const activeParams = (status: string) => {
    const next = new URLSearchParams();
    if (status !== "open") next.set("status", status);
    if (search) next.set("q", params.q ?? "");
    if (ownerFilter) next.set("owner", ownerFilter);
    if (kindFilter) next.set("kind", kindFilter);
    if (categoryFilter) next.set("category", categoryFilter);
    if (fromFilter) next.set("from", fromFilter);
    const value = next.toString();
    return value ? `${routes.ceo.enquiries}?${value}` : routes.ceo.enquiries;
  };
  const detailQuery = activeParams(filter).slice(routes.ceo.enquiries.length);

  const cards = [
    { key: "total", label: "Total Enquiries", value: total, status: "open" },
    { key: "new", label: "New Enquiries", value: newCount, status: "new" },
    { key: "awaiting", label: "Awaiting Response", value: awaiting, status: "open" },
    { key: "contacted", label: "Contacted", value: contacted, status: "contacted" },
  ];

  return (
    <CeoShell
      title={categoryFilter ? ENQUIRY_CATEGORY_LABEL[categoryFilter] : "Enquiries"}
      description="One inbox for general, vehicle, sourcing and quote-request submissions."
      active={categoryFilter ? ENQUIRY_CATEGORY_LABEL[categoryFilter] : "Enquiries"}
    >
      <div>
        <p className="text-sm text-slate">Manage customer enquiries, follow-ups and vehicle-related conversations.</p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <Link key={card.key} href={activeParams(card.status)} className="group">
              <Card className="p-4 transition-colors group-hover:border-charcoal">
                <p className="eyebrow">{card.label}</p>
                <p className="mt-2 font-display text-3xl font-semibold tabular">{card.value}</p>
              </Card>
            </Link>
          ))}
        </div>

        <form method="get" className="mt-6 flex flex-col gap-3 rounded-panel border border-platinum bg-white p-4 lg:flex-row lg:items-end">
          {filter !== "open" && <input type="hidden" name="status" value={filter} />}
          <div className="min-w-0 flex-1">
            <SearchBox label="Search enquiries" name="q" defaultValue={params.q ?? ""} placeholder="Customer, reference, email or vehicle" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:w-[760px] lg:grid-cols-4">
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Category</span>
              <Select name="category" defaultValue={categoryFilter ?? ""} aria-label="Filter by enquiry category">
                <option value="">All categories</option>
                {Object.entries(ENQUIRY_CATEGORY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Owner</span>
              <Select name="owner" defaultValue={ownerFilter} aria-label="Filter by owner">
                <option value="">Everyone</option>
                <option value="unassigned">Nobody yet</option>
                {(people ?? []).filter((person) => person.status === "active").map((person) => (
                  <option key={person.id} value={person.id}>{person.name}</option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Type</span>
              <Select name="kind" defaultValue={kindFilter} aria-label="Filter by enquiry type">
                <option value="">All types</option>
                {Object.entries(ENQUIRY_KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Received</span>
              <TextInput name="from" type="date" defaultValue={fromFilter} aria-label="Filter by received date" />
            </label>
          </div>
          <button type="submit" className="h-12 rounded-full bg-charcoal px-5 text-sm font-semibold text-white lg:self-end">Apply</button>
        </form>

        <nav aria-label="Filter by status" className="mt-5 flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <Link
              key={tab.value}
              href={activeParams(tab.value)}
              aria-current={filter === tab.value ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium",
                filter === tab.value ? "border-charcoal bg-charcoal text-white" : "border-silver bg-white text-charcoal hover:border-charcoal",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        {rows.length === 0 ? (
          <p className="mt-5 rounded-panel border border-dashed border-silver p-6 text-sm text-slate">No enquiries match these filters.</p>
        ) : (
          <div className="mt-5">
            <DataTable
              caption="Enquiries, newest first"
              rowKey={(row) => row.id}
              rows={rows}
              getRowHref={(row) => staff.role === "ceo" ? routes.ceo.mailEnquiry(row.id) : `${routes.ceo.enquiry(row.id)}${detailQuery}`}
              columns={[
                {
                  key: "customer",
                  header: "Customer",
                  render: (row) => {
                    const customer = customerById.get(row.customer_id);
                    return (
                      <span>
                        <span className="block font-medium text-charcoal">{customer?.name ?? "Customer"}</span>
                        <span className="font-mono text-xs text-slate">{row.reference}</span>
                        {customer?.email && <span className="mt-0.5 block max-w-[220px] truncate text-xs text-slate">{customer.email}</span>}
                      </span>
                    );
                  },
                },
                {
                  key: "enquiry",
                  header: "Enquiry",
                  render: (row) => (
                    <span>
                      <span className="block text-sm font-medium">{enquiryCategory(row) === "general" ? row.source_path === "/contact" ? "Contact" : "General Enquiry" : ENQUIRY_CATEGORY_LABEL[enquiryCategory(row)]}</span>
                      {row.subject && <span className="mt-0.5 block max-w-[260px] truncate text-xs text-slate">{row.subject}</span>}
                      {row.message && <span className="mt-0.5 block max-w-[260px] truncate text-xs text-slate">{row.message}</span>}
                    </span>
                  ),
                },
                {
                  key: "vehicle",
                  header: "Vehicle",
                  render: (row) => {
                    const vehicle = row.vehicle_id ? vehicleById.get(row.vehicle_id) : null;
                    const details = sourcingById.get(row.id);
                    return vehicle
                      ? <span><span className="block text-sm font-medium">{vehicleTitle(vehicle)}</span><span className="font-mono text-xs text-slate">{vehicle.stock_number}</span></span>
                      : details
                        ? <span className="text-sm text-slate">{SOURCING_FIELDS.filter(([key]) => details[key]).map(([key, label]) => `${label}: ${details[key]}`).join(" · ") || "Requirements in message"}</span>
                        : <span className="text-sm text-slate">{row.vehicle_snapshot || "Not specified"}</span>;
                  },
                },
                { key: "owner", header: "Owner", render: (row) => (row.assigned_to ? staffById.get(row.assigned_to) ?? "Staff" : <span className="text-slate">Nobody</span>) },
                {
                  key: "response",
                  header: "Response",
                  render: (row) => row.first_response_at
                    ? <Chip tone="outline">Replied</Chip>
                    : <Chip tone="brand">Awaiting response</Chip>,
                },
                { key: "received", header: "Received", render: (row) => <span className="whitespace-nowrap">{formatDate(row.created_at)}</span> },
                { key: "status", header: "Status", render: (row) => <StatusChip status={ENQUIRY_STATUS_LABEL[row.status]} /> },
              ]}
            />
          </div>
        )}
      </div>
    </CeoShell>
  );
}
