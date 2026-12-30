import { describe, expect, it } from "vitest";
import { Document } from "mupdf";
import { RAG_COMPANY } from "@/lib/company";
import { bytesMatchDeclaredType, isBusinessDocumentMime, normaliseBusinessMime } from "@/lib/documents/files";
import {
  allowedTransitions,
  buildProformaSnapshot,
  canTransition,
  commercialHandoff,
  filterLibraryItems,
  missingAssociations,
  resolveLetterhead,
  type LibraryItem,
} from "@/lib/documents/model";
import { renderOfficePdf } from "@/lib/pdf/OfficeDocumentPdf";
import { ceoNav } from "@/lib/portals";
import { PERMISSION_AREAS } from "@/lib/permissions";
import { quoteTotals } from "@/lib/quotes";

const item = (patch: Partial<LibraryItem>): LibraryItem => ({
  id: "1",
  href: "/ceo/documents/library/1",
  title: "Introduction",
  reference: "LTR-2026-0001",
  categoryKey: "letters",
  typeLabel: "Introduction letters",
  status: "issued",
  customerName: "Ada Boateng",
  vehicleLabel: "2020 Ferrari Roma",
  createdAt: "2026-03-02T00:00:00.000Z",
  issuedOn: "2026-03-02",
  searchable: "Introduction LTR-2026-0001 Ada Boateng 2020 Ferrari Roma",
  ...patch,
});

describe("document office rules", () => {
  it("keeps quotations, invoices, and receipts on their existing workflows", () => {
    expect(commercialHandoff("quotation")).toBe("quote");
    expect(commercialHandoff("commercial_invoice")).toBe("invoice");
    expect(commercialHandoff("receipt")).toBe("receipt");
    expect(commercialHandoff("proforma")).toBeNull();
    expect(commercialHandoff("payment_confirmation")).toBeNull();
  });

  it("follows separate status paths for generated documents and uploads", () => {
    expect(canTransition("draft", "issued", "generated")).toBe(false);
    expect(canTransition("approved", "issued", "generated")).toBe(true);
    expect(canTransition("issued", "sent", "generated")).toBe(true);
    expect(allowedTransitions("available", "upload")).toEqual(["archived", "expired"]);
    expect(canTransition("available", "issued", "upload")).toBe(false);
    expect(missingAssociations(["payment", "customer"], { payment: null, customer: "c" })).toEqual(["payment"]);
  });

  it("hides the documents office from sales and finance and records CEO-only access", () => {
    expect(ceoNav("ceo").some((entry) => entry.label === "Documents")).toBe(true);
    expect(ceoNav("sales").some((entry) => entry.label === "Documents")).toBe(false);
    expect(ceoNav("finance").some((entry) => entry.label === "Documents")).toBe(false);
    expect(PERMISSION_AREAS.find((area) => area.area === "Business documents")?.access).toEqual({
      ceo: "Full",
      administrator: "None",
      sales: "None",
      finance: "None",
    });
  });

  it("searches and filters the shared library", () => {
    const rows = [
      item({}),
      item({ id: "2", title: "Bill of lading", reference: null, categoryKey: "shipping", typeLabel: "Bills of lading", status: "available", createdAt: "2026-01-01T00:00:00.000Z", searchable: "Bill of lading" }),
    ];
    expect(filterLibraryItems(rows, { category: "letters", query: "ada" }).map((row) => row.id)).toEqual(["1"]);
    expect(filterLibraryItems(rows, { sort: "oldest" }).map((row) => row.id)).toEqual(["2", "1"]);
    expect(filterLibraryItems(rows, { status: "available" })).toHaveLength(1);
  });

  it("uses company settings for new letterhead and falls back to the public company record", () => {
    expect(resolveLetterhead(null).phone).toBe(RAG_COMPANY.phoneDisplay);
    expect(resolveLetterhead({ phone_display: "+1 425 000 0000", legal_name: "Raptors Auto Group LLC" }).phone).toBe("+1 425 000 0000");
    expect(resolveLetterhead({ legal_name: "Raptors Auto Group LLC" }).email).toBe(RAG_COMPANY.publicEmail);
  });

  it("copies quotation totals into a proforma snapshot without inventing a balance", () => {
    const lines = [
      { kind: "vehicle" as const, label: "Vehicle", amount_cents: 1_000_000, quantity: 1, unit_price_cents: 1_000_000, discount_percent_basis_points: 0 },
      { kind: "ocean_freight" as const, label: "Shipping", amount_cents: 25_000, quantity: 1, unit_price_cents: 25_000, discount_percent_basis_points: 0 },
    ];
    const snapshot = buildProformaSnapshot({
      quoteId: "q",
      quoteNumber: "Q-2026-0001",
      customerName: "Ada",
      vehicleTitle: "Roma",
      validUntil: "2026-04-01",
      lines,
    });
    expect(snapshot.totalCents).toBe(quoteTotals(lines).totalCents);
    expect(snapshot.lines.reduce((sum, line) => sum + line.amountCents, 0)).toBe(snapshot.totalCents);
    expect(snapshot).not.toHaveProperty("balanceCents");
  });

  it("accepts declared office files only when the header matches", () => {
    expect(isBusinessDocumentMime("application/pdf")).toBe(true);
    expect(isBusinessDocumentMime("image/webp")).toBe(false);
    expect(normaliseBusinessMime("application/octet-stream", "statement.docx")).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    expect(bytesMatchDeclaredType("application/pdf", pdf, "quote.pdf")).toBe(true);
    expect(bytesMatchDeclaredType("application/pdf", pdf, "quote.docx")).toBe(true);
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
    expect(bytesMatchDeclaredType("application/vnd.openxmlformats-officedocument.wordprocessingml.document", zip, "letter.docx")).toBe(true);
    expect(bytesMatchDeclaredType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", zip, "letter.docx")).toBe(false);
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(bytesMatchDeclaredType("application/msword", ole, "letter.doc")).toBe(true);
    expect(bytesMatchDeclaredType("application/vnd.ms-excel", ole, "letter.doc")).toBe(false);
  });
});

describe("office PDF", () => {
  it("renders a letter on the company letterhead without changing the snapshot text", async () => {
    const letterhead = resolveLetterhead({
      legal_name: "Raptors Auto Group LLC",
      phone_display: "+1 (425) 324-4669",
      public_email: "ceo@raptorsag.com",
      website_url: "https://raptorsag.com",
      business_address: "3016 NE 140th St\nSeattle, Washington 98125, USA",
      correspondence_address: "101 Skyline Dr\nArlington, Wisconsin, USA",
      licence: null,
    });
    const pdf = await renderOfficePdf({
      layout: "letter",
      title: "Introduction",
      reference: "LTR-2026-0004",
      issueDate: "2026-03-17",
      draft: false,
      letterhead,
      letter: {
        recipientName: "Ada Boateng",
        recipientAddress: "14 Independence Ave\nAccra",
        subject: "Vehicle introduction",
        bodyText: "Thank you for your enquiry.\n\nWe can prepare the next quotation from the existing vehicle record.",
        signatoryName: "Nigeria",
        signatoryTitle: "Chief Executive Officer",
        closing: "Yours sincerely,",
      },
    });
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    const text = Document.openDocument(pdf, "application/pdf").loadPage(0).toStructuredText("").asText();
    expect(text).toContain("Raptors Auto Group LLC");
    expect(text).toContain("Ada Boateng");
    expect(text).toContain("Vehicle introduction");
    expect(text).toContain("LTR-2026-0004");
    expect(text).toContain("Thank you for your enquiry.");
    expect(text).toContain("Official document");
  }, 60_000);
});
