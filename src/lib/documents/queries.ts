import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Customer,
  Database,
  DocumentActivity,
  DocumentCategory,
  DocumentTypeRow,
  OfficeDocument,
  Vehicle,
} from "@/lib/db/types";
import { DOCUMENT_STATUS_LABEL, filterLibraryItems, type LibraryItem } from "@/lib/documents/model";
import { routes } from "@/lib/routes";
import { vehicleTitle } from "@/lib/quotes";
import { QUOTE_STATUS_LABEL } from "@/lib/quotes";

type Client = SupabaseClient<Database>;

export async function loadDocumentCatalog(supabase: Client) {
  const [{ data: categories, error: categoryError }, { data: types, error: typeError }] = await Promise.all([
    supabase.from("document_categories").select("*").order("sort_order"),
    supabase.from("document_types").select("*").eq("active", true).order("sort_order"),
  ]);
  if (categoryError) throw new Error(categoryError.message);
  if (typeError) throw new Error(typeError.message);
  return {
    categories: categories ?? [],
    types: types ?? [],
  };
}

export async function loadOfficeDocument(supabase: Client, id: string) {
  const { data: document, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!document) return null;
  const [{ data: type }, { data: category }, { data: versions }, { data: activity }] = await Promise.all([
    supabase.from("document_types").select("*").eq("id", document.type_id).maybeSingle(),
    supabase.from("document_categories").select("*").eq("id", document.category_id).maybeSingle(),
    supabase.from("document_versions").select("*").eq("document_id", document.id).order("version_number", { ascending: false }),
    supabase.from("document_activity").select("*").eq("document_id", document.id).order("at", { ascending: false }).limit(40),
  ]);
  return {
    document,
    type: type ?? null,
    category: category ?? null,
    versions: versions ?? [],
    activity: activity ?? [],
  };
}

function registryItem(
  document: OfficeDocument,
  category: DocumentCategory | undefined,
  type: DocumentTypeRow | undefined,
  customerName: string | null,
  vehicleLabel: string | null,
): LibraryItem {
  const reference = document.reference;
  const title = document.title;
  return {
    id: document.id,
    href: routes.ceo.document(document.id),
    title,
    reference,
    categoryKey: category?.key ?? "general",
    typeLabel: type?.label ?? "Document",
    status: document.status,
    customerName,
    vehicleLabel,
    createdAt: document.created_at,
    issuedOn: document.issue_date,
    searchable: [title, reference, customerName, vehicleLabel, type?.label, DOCUMENT_STATUS_LABEL[document.status]].filter(Boolean).join(" "),
  };
}

export async function loadDocumentLibrary(supabase: Client, filters: {
  category?: string | null;
  status?: string | null;
  type?: string | null;
  query?: string | null;
  sort?: string | null;
}) {
  const [{ data: documents, error }, { data: categories }, { data: types }, { data: quotes }, { data: invoices }, { data: receipts }, { data: media }, { data: shipmentDocs }] = await Promise.all([
    supabase.from("documents").select("*").order("created_at", { ascending: false }).limit(300),
    supabase.from("document_categories").select("*"),
    supabase.from("document_types").select("*"),
    supabase.from("quotes").select("id, number, status, customer_id, vehicle_id, created_at, sent_at, valid_until").order("created_at", { ascending: false }).limit(200),
    supabase.from("invoices").select("id, number, status, order_id, created_at, sent_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("receipts").select("id, number, order_id, amount_cents, issued_at").order("issued_at", { ascending: false }).limit(200),
    supabase.from("vehicle_media").select("id, vehicle_id, document_kind, created_at").eq("kind", "document").order("created_at", { ascending: false }).limit(200),
    supabase.from("shipment_documents").select("id, shipment_id, kind, label, created_at").order("created_at", { ascending: false }).limit(200),
  ]);
  if (error) throw new Error(error.message);

  const categoryById = new Map((categories ?? []).map((row) => [row.id, row]));
  const typeById = new Map((types ?? []).map((row) => [row.id, row]));
  const customerIds = [...new Set((documents ?? []).map((row) => row.customer_id).filter((id): id is string => Boolean(id)))];
  const quoteCustomerIds = [...new Set((quotes ?? []).map((row) => row.customer_id))];
  const vehicleIds = [...new Set([
    ...(documents ?? []).map((row) => row.vehicle_id),
    ...(quotes ?? []).map((row) => row.vehicle_id),
    ...(media ?? []).map((row) => row.vehicle_id),
  ].filter((id): id is string => Boolean(id)))];
  const orderIds = [...new Set([
    ...(invoices ?? []).map((row) => row.order_id),
    ...(receipts ?? []).map((row) => row.order_id),
  ])];

  const [{ data: customers }, { data: vehicles }, { data: orders }] = await Promise.all([
    customerIds.length || quoteCustomerIds.length
      ? supabase.from("customers").select("id, name").in("id", [...new Set([...customerIds, ...quoteCustomerIds])])
      : Promise.resolve({ data: [] as Pick<Customer, "id" | "name">[] }),
    vehicleIds.length
      ? supabase.from("vehicles").select("id, year, make, model, trim, stock_number").in("id", vehicleIds)
      : Promise.resolve({ data: [] as Pick<Vehicle, "id" | "year" | "make" | "model" | "trim" | "stock_number">[] }),
    orderIds.length
      ? supabase.from("orders").select("id, reference, customer_id, vehicle_id").in("id", orderIds)
      : Promise.resolve({ data: [] as { id: string; reference: string | null; customer_id: string; vehicle_id: string }[] }),
  ]);
  const customerName = new Map((customers ?? []).map((row) => [row.id, row.name]));
  const vehicleLabel = new Map((vehicles ?? []).map((row) => [row.id, vehicleTitle(row)]));
  const orderById = new Map((orders ?? []).map((row) => [row.id, row]));
  const missingCustomerIds = [...new Set((orders ?? []).map((order) => order.customer_id).filter((id) => !customerName.has(id)))];
  const missingVehicleIds = [...new Set((orders ?? []).map((order) => order.vehicle_id).filter((id) => !vehicleLabel.has(id)))];
  if (missingCustomerIds.length) {
    const { data } = await supabase.from("customers").select("id, name").in("id", missingCustomerIds);
    for (const row of data ?? []) customerName.set(row.id, row.name);
  }
  if (missingVehicleIds.length) {
    const { data } = await supabase.from("vehicles").select("id, year, make, model, trim").in("id", missingVehicleIds);
    for (const row of data ?? []) vehicleLabel.set(row.id, vehicleTitle(row));
  }

  const registry = (documents ?? []).map((document) => registryItem(
    document,
    categoryById.get(document.category_id),
    typeById.get(document.type_id),
    document.customer_id ? customerName.get(document.customer_id) ?? null : null,
    document.vehicle_id ? vehicleLabel.get(document.vehicle_id) ?? null : null,
  ));

  const quoteItems: LibraryItem[] = (quotes ?? []).map((quote) => ({
    id: quote.id,
    href: routes.ceo.quote(quote.id),
    title: quote.number ? `Quotation ${quote.number}` : "Quotation draft",
    reference: quote.number,
    categoryKey: "commercial",
    typeLabel: "Quotations",
    status: quote.status,
    customerName: customerName.get(quote.customer_id) ?? null,
    vehicleLabel: vehicleLabel.get(quote.vehicle_id) ?? null,
    createdAt: quote.created_at,
    issuedOn: quote.sent_at?.slice(0, 10) ?? null,
    searchable: [quote.number, "quotation", customerName.get(quote.customer_id), vehicleLabel.get(quote.vehicle_id), QUOTE_STATUS_LABEL[quote.status]].filter(Boolean).join(" "),
  }));

  const invoiceItems: LibraryItem[] = (invoices ?? []).map((invoice) => {
    const order = orderById.get(invoice.order_id);
    return {
      id: invoice.id,
      href: routes.ceo.order(invoice.order_id),
      title: invoice.number ? `Invoice ${invoice.number}` : "Commercial invoice",
      reference: invoice.number,
      categoryKey: "commercial",
      typeLabel: "Commercial invoices",
      status: invoice.status,
      customerName: order ? customerName.get(order.customer_id) ?? null : null,
      vehicleLabel: order ? vehicleLabel.get(order.vehicle_id) ?? null : null,
      createdAt: invoice.created_at,
      issuedOn: invoice.sent_at?.slice(0, 10) ?? null,
      searchable: [invoice.number, "invoice", order?.reference].filter(Boolean).join(" "),
    };
  });

  const receiptItems: LibraryItem[] = (receipts ?? []).map((receipt) => {
    const order = orderById.get(receipt.order_id);
    return {
      id: receipt.id,
      href: routes.ceo.order(receipt.order_id),
      title: receipt.number ? `Receipt ${receipt.number}` : "Payment receipt",
      reference: receipt.number,
      categoryKey: "commercial",
      typeLabel: "Receipts",
      status: "issued",
      customerName: order ? customerName.get(order.customer_id) ?? null : null,
      vehicleLabel: order ? vehicleLabel.get(order.vehicle_id) ?? null : null,
      createdAt: receipt.issued_at,
      issuedOn: receipt.issued_at.slice(0, 10),
      searchable: [receipt.number, "receipt", order?.reference].filter(Boolean).join(" "),
    };
  });

  const mediaItems: LibraryItem[] = (media ?? []).map((file) => ({
    id: file.id,
    href: routes.ceo.vehicleMedia(file.vehicle_id),
    title: `Vehicle file · ${file.document_kind ?? "document"}`,
    reference: null,
    categoryKey: "vehicle",
    typeLabel: "Supporting vehicle files",
    status: "available",
    customerName: null,
    vehicleLabel: vehicleLabel.get(file.vehicle_id) ?? null,
    createdAt: file.created_at,
    issuedOn: null,
    searchable: ["vehicle", file.document_kind, vehicleLabel.get(file.vehicle_id)].filter(Boolean).join(" "),
  }));

  const shippingItems: LibraryItem[] = (shipmentDocs ?? []).map((file) => ({
    id: file.id,
    href: routes.ceo.shipment(file.shipment_id),
    title: file.label,
    reference: null,
    categoryKey: "shipping",
    typeLabel: file.kind.replaceAll("_", " "),
    status: "available",
    customerName: null,
    vehicleLabel: null,
    createdAt: file.created_at,
    issuedOn: null,
    searchable: [file.label, file.kind, "shipping"].join(" "),
  }));

  return filterLibraryItems([...registry, ...quoteItems, ...invoiceItems, ...receiptItems, ...mediaItems, ...shippingItems], filters);
}

export async function loadDocumentOverview(supabase: Client) {
  const today = new Date();
  const soon = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const start = today.toISOString().slice(0, 10);
  const [documents, quotes, invoices, receipts, media, shipmentDocs, pending, expiringDocs, expiringQuotes, activity, recent] = await Promise.all([
    supabase.from("documents").select("id", { count: "exact", head: true }).neq("status", "archived"),
    supabase.from("quotes").select("id", { count: "exact", head: true }).neq("status", "superseded"),
    supabase.from("invoices").select("id", { count: "exact", head: true }),
    supabase.from("receipts").select("id", { count: "exact", head: true }),
    supabase.from("vehicle_media").select("id", { count: "exact", head: true }).eq("kind", "document"),
    supabase.from("shipment_documents").select("id", { count: "exact", head: true }),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("status", "pending_approval"),
    supabase.from("documents").select("id, title, reference, expiry_date, status").gte("expiry_date", start).lte("expiry_date", soon).not("status", "in", "(archived,superseded,expired)").order("expiry_date").limit(6),
    supabase.from("quotes").select("id, number, valid_until, status").gte("valid_until", start).lte("valid_until", soon).in("status", ["draft", "previewed", "sent"]).order("valid_until").limit(6),
    supabase.from("document_activity").select("*").order("at", { ascending: false }).limit(8),
    loadDocumentLibrary(supabase, { sort: "newest" }),
  ]);
  const total = [documents, quotes, invoices, receipts, media, shipmentDocs].reduce((sum, result) => sum + (result.count ?? 0), 0);
  return {
    total,
    awaitingApproval: pending.count ?? 0,
    expiring: [
      ...(expiringDocs.data ?? []).map((row) => ({ href: routes.ceo.document(row.id), label: row.reference ?? row.title, when: row.expiry_date ?? "" })),
      ...(expiringQuotes.data ?? []).map((row) => ({ href: routes.ceo.quote(row.id), label: row.number ?? "Quotation draft", when: row.valid_until })),
    ].sort((a, b) => a.when.localeCompare(b.when)).slice(0, 6),
    activity: (activity.data ?? []) as DocumentActivity[],
    recent: recent.slice(0, 6),
  };
}

export async function loadPicklists(supabase: Client) {
  const [customers, vehicles, enquiries, quotes, orders, payments, shipments] = await Promise.all([
    supabase.from("customers").select("id, name, email").order("name").limit(200),
    supabase.from("vehicles").select("id, year, make, model, trim, stock_number").order("created_at", { ascending: false }).limit(200),
    supabase.from("enquiries").select("id, reference, subject").order("created_at", { ascending: false }).limit(200),
    supabase.from("quotes").select("id, number, status").order("created_at", { ascending: false }).limit(200),
    supabase.from("orders").select("id, reference, status").order("created_at", { ascending: false }).limit(200),
    supabase.from("payments").select("id, amount_cents, received_on, funds_cleared_in_bank").order("received_on", { ascending: false }).limit(200),
    supabase.from("shipments").select("id, reference").order("created_at", { ascending: false }).limit(200),
  ]);
  return {
    customers: customers.data ?? [],
    vehicles: vehicles.data ?? [],
    enquiries: enquiries.data ?? [],
    quotes: quotes.data ?? [],
    orders: orders.data ?? [],
    payments: payments.data ?? [],
    shipments: shipments.data ?? [],
  };
}
