import { RAG_COMPANY } from "@/lib/company";
import type { SiteSettings } from "@/lib/db/types";
import { quoteLineAmounts, quoteTotals } from "@/lib/quotes";
import type { QuoteLine } from "@/lib/db/types";

export const DOCUMENT_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "issued",
  "sent",
  "accepted",
  "rejected",
  "superseded",
  "expired",
  "archived",
  "uploaded",
  "available",
] as const;

export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];
export type DocumentOrigin = "generated" | "upload";
export type DocumentLayout = "letter" | "proforma" | "agreement" | "inspection" | "generic" | "quotation" | "invoice" | "receipt";
export type DocumentWorkflow = "link" | "generated" | "upload" | "either";
export type AssociationKey = "customer" | "vehicle" | "enquiry" | "quote" | "order" | "payment" | "shipment";

export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending approval",
  approved: "Approved",
  issued: "Issued",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  superseded: "Superseded",
  expired: "Expired",
  archived: "Archived",
  uploaded: "Uploaded",
  available: "Available",
};

const GENERATED_TRANSITIONS: Record<string, DocumentStatus[]> = {
  draft: ["pending_approval", "archived"],
  pending_approval: ["approved", "rejected", "draft"],
  rejected: ["draft", "archived"],
  approved: ["issued", "draft"],
  issued: ["sent", "accepted", "rejected", "superseded", "expired", "archived"],
  sent: ["accepted", "rejected", "issued", "expired", "archived", "superseded"],
  accepted: ["issued", "archived"],
  superseded: ["archived"],
  expired: ["issued", "archived"],
};

const UPLOAD_TRANSITIONS: Record<string, DocumentStatus[]> = {
  uploaded: ["available", "archived"],
  available: ["archived", "expired"],
  expired: ["archived"],
};

export function isDocumentStatus(value: string): value is DocumentStatus {
  return (DOCUMENT_STATUSES as readonly string[]).includes(value);
}

export function allowedTransitions(status: string, origin: DocumentOrigin): DocumentStatus[] {
  const table = origin === "upload" ? UPLOAD_TRANSITIONS : GENERATED_TRANSITIONS;
  return table[status] ?? [];
}

export function canTransition(from: string, to: string, origin: DocumentOrigin) {
  return allowedTransitions(from, origin).includes(to as DocumentStatus);
}

export type DocumentField =
  | "title"
  | "recipient"
  | "subject"
  | "body"
  | "signatory"
  | "description"
  | "notes"
  | "issueDate"
  | "expiry"
  | AssociationKey;

export function fieldsForDocument(layout: string | null, workflow: DocumentWorkflow): DocumentField[] {
  if (workflow === "upload") {
    return ["title", "description", "notes", "expiry", "customer", "vehicle", "enquiry", "quote", "order", "payment", "shipment"];
  }
  if (layout === "letter") return ["title", "recipient", "subject", "body", "signatory", "customer", "issueDate", "expiry", "notes"];
  if (layout === "proforma") return ["title", "quote", "notes", "expiry"];
  if (layout === "agreement") return ["title", "customer", "vehicle", "description", "body", "signatory", "expiry", "notes"];
  if (layout === "inspection") return ["title", "vehicle", "description", "body", "notes"];
  return ["title", "description", "body", "customer", "vehicle", "enquiry", "quote", "order", "payment", "shipment", "expiry", "notes"];
}

export function commercialHandoff(typeKey: string): "quote" | "invoice" | "receipt" | null {
  if (typeKey === "quotation") return "quote";
  if (typeKey === "commercial_invoice") return "invoice";
  if (typeKey === "receipt") return "receipt";
  return null;
}

export function missingAssociations(
  requires: string[],
  values: Partial<Record<AssociationKey, string | null>>,
) {
  return requires.filter((key): key is AssociationKey => {
    const value = values[key as AssociationKey];
    return !value;
  });
}

export type Letterhead = {
  legalName: string;
  phone: string;
  email: string;
  website: string;
  businessAddress: string;
  correspondenceAddress: string;
  licence: string | null;
};

export function resolveLetterhead(settings: Partial<SiteSettings> | null | undefined): Letterhead {
  return {
    legalName: settings?.legal_name?.trim() || RAG_COMPANY.legalName,
    phone: settings?.phone_display?.trim() || RAG_COMPANY.phoneDisplay,
    email: settings?.public_email?.trim() || RAG_COMPANY.publicEmail,
    website: settings?.website_url?.trim() || RAG_COMPANY.websiteUrl,
    businessAddress: settings?.business_address?.trim() || RAG_COMPANY.businessAddress,
    correspondenceAddress: settings?.correspondence_address?.trim() || RAG_COMPANY.correspondenceAddress,
    licence: settings?.licence?.trim() || null,
  };
}

export type LetterBody = {
  recipientName: string;
  recipientAddress: string;
  subject: string;
  bodyText: string;
  signatoryName: string;
  signatoryTitle: string;
  closing: string;
};

export type ProformaLineSnapshot = { label: string; kind: string; amountCents: number };
export type ProformaSnapshot = {
  quoteId: string;
  quoteNumber: string | null;
  customerName: string;
  vehicleTitle: string;
  lines: ProformaLineSnapshot[];
  totalCents: number;
  validUntil: string | null;
  currency: "USD";
};

export function buildProformaSnapshot(input: {
  quoteId: string;
  quoteNumber: string | null;
  customerName: string;
  vehicleTitle: string;
  validUntil: string | null;
  lines: Pick<QuoteLine, "kind" | "label" | "amount_cents" | "quantity" | "unit_price_cents" | "discount_percent_basis_points">[];
}): ProformaSnapshot {
  const totals = quoteTotals(input.lines);
  const amounts = quoteLineAmounts(input.lines);
  return {
    quoteId: input.quoteId,
    quoteNumber: input.quoteNumber,
    customerName: input.customerName,
    vehicleTitle: input.vehicleTitle,
    lines: input.lines.map((line, index) => ({ label: line.label, kind: line.kind, amountCents: amounts[index] ?? 0 })),
    totalCents: totals.totalCents,
    validUntil: input.validUntil,
    currency: "USD",
  };
}

export function plainLetterBody(value: string) {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\r\n/g, "\n")
    .trim();
}

export function letterParagraphs(value: string) {
  return plainLetterBody(value).split(/\n{2,}/).map((paragraph) => paragraph.replace(/\n/g, " ").trim()).filter(Boolean);
}

export type LibraryItem = {
  id: string;
  href: string;
  title: string;
  reference: string | null;
  categoryKey: string;
  typeLabel: string;
  status: string;
  customerName: string | null;
  vehicleLabel: string | null;
  createdAt: string;
  issuedOn: string | null;
  searchable: string;
};

export function filterLibraryItems(items: LibraryItem[], filters: {
  category?: string | null;
  status?: string | null;
  type?: string | null;
  query?: string | null;
  sort?: string | null;
}) {
  const query = filters.query?.trim().toLowerCase() ?? "";
  const filtered = items.filter((item) => {
    if (filters.category && item.categoryKey !== filters.category) return false;
    if (filters.status && item.status !== filters.status) return false;
    if (filters.type && item.typeLabel !== filters.type) return false;
    if (query && !item.searchable.toLowerCase().includes(query)) return false;
    return true;
  });
  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (filters.sort === "oldest") return a.createdAt.localeCompare(b.createdAt);
    if (filters.sort === "reference") return (a.reference ?? "").localeCompare(b.reference ?? "");
    return b.createdAt.localeCompare(a.createdAt);
  });
  return sorted;
}

export function typeKeyFromLabel(label: string) {
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
  return key || "custom_type";
}
