import { describe, expect, it } from "vitest";
import type { InvoiceDocument, ReceiptDocument } from "@/lib/order-document";
import { depositSchedule, moneyPosition, orderStepIndex, wireReady } from "@/lib/orders";
import { renderInvoicePdf } from "@/lib/pdf/InvoicePdf";
import { renderReceiptPdf } from "@/lib/pdf/ReceiptPdf";
import { Document } from "mupdf";

describe("moneyPosition", () => {
  it("computes paid-to-date, balance and shortfall in integer cents", () => {
    expect(moneyPosition(45_000_00, 72_000_00, 45_000_00)).toEqual({
      paidCents: 45_000_00,
      balanceCents: 27_000_00,
      shortfallCents: 27_000_00,
      depositOutstandingCents: 0,
      payInFull: false,
      paidInFull: false,
      depositMet: true,
    });
    expect(moneyPosition(0, 72_000_00, 0).payInFull).toBe(true);
    expect(moneyPosition(72_000_00, 72_000_00, 0).paidInFull).toBe(true);
    expect(moneyPosition(10_000_00, 72_000_00, 45_000_00).depositOutstandingCents).toBe(35_000_00);
  });
});

describe("depositSchedule", () => {
  it("treats a zero deposit as pay in full", () => {
    expect(depositSchedule(50_000_00, 0)).toEqual({ depositCents: 0, balanceCents: 50_000_00, payInFull: true });
    expect(depositSchedule(50_000_00, 10_000_00)).toEqual({ depositCents: 10_000_00, balanceCents: 40_000_00, payInFull: false });
    expect(depositSchedule(50_000_00, 80_000_00).depositCents).toBe(50_000_00);
  });
});

describe("order helpers", () => {
  it("advances the gated step index after invoice, deposit and balance", () => {
    expect(orderStepIndex("awaiting_deposit", false, 0, 10_000_00)).toBe(0);
    expect(orderStepIndex("awaiting_deposit", true, 0, 10_000_00)).toBe(1);
    expect(orderStepIndex("deposit_received", true, 10_000_00, 10_000_00)).toBe(2);
    expect(orderStepIndex("paid_in_full", true, 50_000_00, 10_000_00)).toBe(3);
    expect(orderStepIndex("shipped", true, 50_000_00, 10_000_00)).toBe(4);
  });

  it("requires bank name, account name and account number before an invoice can go", () => {
    expect(wireReady({ bank_name: null, account_name: "Raptors", account_number: "1" })).toBe(false);
    expect(wireReady({ bank_name: "Bank", account_name: "Raptors Auto Group", account_number: "12345678" })).toBe(true);
  });
});

const settings = {
  legal_name: "Raptors Auto Group",
  licence: null,
  city: "Miami",
  bank_name: "Example Bank",
  account_name: "Raptors Auto Group",
  account_number: "00000000",
  routing: null,
  swift: null,
  bank_address: null,
  wire_notes: null,
  zelle_email: "thedoubleraptor@gmail.com",
  business_address: "3016 NE 140th St, Seattle, Washington 98125, USA",
  correspondence_address: "101 Skyline Dr, Arlington, Wisconsin, USA",
};

const customer = {
  id: "c",
  name: "Sample Customer",
  email: "sample@example.com",
  whatsapp: null,
  country: null,
  preferred_contact: "email" as const,
  created_at: "",
  updated_at: "",
};

const vehicle = {
  id: "v",
  vin: "SAMPLEVIN00000001",
  stock_number: "RA-0001",
  slug: "sample",
  year: 2020,
  make: "Sample",
  model: "Model",
  make_manual: false,
  model_manual: false,
  make_reference_id: null,
  model_reference_id: null,
  trim: null,
  body: null,
  body_description: null,
  body_source_value: null,
  fuel: null,
  transmission: null,
  drivetrain: null,
  engine: null,
  power: null,
  exterior: null,
  interior: null,
  mileage: 1000,
  title_status: "clean" as const,
  location: "Miami, FL",
  price_cents: 50_000_00,
  currency: "USD" as const,
  status: "reserved" as const,
  export_ready: true,
  is_mock: false,
  description: null,
  features: [],
  vehicle_condition: null,
  mileage_unit: "mi" as const,
  horsepower: null,
  horsepower_unit: "hp" as const,
  torque: null,
  torque_unit: "lb-ft" as const,
  specifications: [],
  notes: null,
  version: 1,
  created_by: null,
  approved_by: null,
  approved_at: null,
  withdrawn_reason: null,
  created_at: "",
  updated_at: "",
};

describe("invoice and receipt PDFs", () => {
  it("renders an invoice preview buffer", async () => {
    const doc: InvoiceDocument = {
      order: {
        id: "o",
        reference: "O-2026-0001",
        quote_id: "q",
        customer_id: "c",
        vehicle_id: "v",
        destination_id: "d",
        status: "awaiting_deposit",
        total_cents: 52_000_00,
        deposit_cents: 20_000_00,
        paid_cents: 0,
        balance_cents: 52_000_00,
        payment_ref: null,
        reservation_release_on: null,
        cancelled_at: null,
        cancelled_reason: null,
        created_at: "",
        updated_at: "",
      },
      invoice: {
        id: "i",
        order_id: "o",
        supersedes_id: null,
        number: null,
        status: "draft",
        total_cents: 52_000_00,
        deposit_cents: 20_000_00,
        deposit_due: "2026-12-01",
        payment_ref: null,
        not_included: "Import duty.",
        customer_note: null,
        shipping_method: "container",
        notes: null,
        revision: 1,
        previewed_revision: null,
        pdf_path: null,
        sent_at: null,
        sent_by: null,
        sent_to: null,
        created_at: "",
        updated_at: "",
      },
      lines: [
        { id: "l1", invoice_id: "i", kind: "vehicle", label: "2020 Sample Make Model", amount_cents: 50_000_00, currency: "USD", position: 0 },
        { id: "l2", invoice_id: "i", kind: "ocean_freight", label: "Ocean freight", amount_cents: 2_000_00, currency: "USD", position: 1 },
      ],
      local: [],
      customer,
      vehicle,
      destination: {
        id: "d",
        country: "Ghana",
        port: "Tema",
        country_manual: false,
        port_manual: false,
        status: "open",
        notes: null,
        methods: null,
        transit_range: null,
        documents_note: null,
        rules_confirmed_on: null,
        rules_confirmed_by: null,
        status_set_by: null,
        status_set_at: null,
        created_by: null,
        created_at: "",
        updated_at: "",
      },
      settings,
      totals: { subtotalCents: 52_000_00, discountCents: 0, totalCents: 52_000_00, localEstimateCents: 0 },
    };
    const pdf = await renderInvoicePdf(doc, { draft: true });
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(1_000);
  }, 60_000);

  it("renders a receipt buffer with paid-to-date and balance", async () => {
    const doc: ReceiptDocument = {
      order: {
        id: "o",
        reference: "O-2026-0001",
        quote_id: "q",
        customer_id: "c",
        vehicle_id: "v",
        destination_id: null,
        status: "deposit_received",
        total_cents: 52_000_00,
        deposit_cents: 20_000_00,
        paid_cents: 20_000_00,
        balance_cents: 32_000_00,
        payment_ref: "RAG-2026-0001",
        reservation_release_on: null,
        cancelled_at: null,
        cancelled_reason: null,
        created_at: "",
        updated_at: "",
      },
      invoice: {
        id: "i",
        order_id: "o",
        supersedes_id: null,
        number: "INV-2026-0001",
        status: "sent",
        total_cents: 52_000_00,
        deposit_cents: 20_000_00,
        deposit_due: null,
        payment_ref: "RAG-2026-0001",
        not_included: "",
        customer_note: null,
        shipping_method: "container",
        notes: null,
        revision: 1,
        previewed_revision: 1,
        pdf_path: "invoices/i/INV-2026-0001.pdf",
        sent_at: "2026-11-22T00:00:00.000Z",
        sent_by: null,
        sent_to: "sample@example.com",
        created_at: "",
        updated_at: "",
      },
      receipt: {
        id: "r",
        number: "REC-2026-0001",
        payment_id: "p",
        order_id: "o",
        amount_cents: 20_000_00,
        paid_to_date_cents: 20_000_00,
        balance_cents: 32_000_00,
        paid_in_full: false,
        pdf_path: null,
        issued_at: "2026-11-22T00:00:00.000Z",
        issued_to: "sample@example.com",
      },
      payment: {
        id: "p",
        order_id: "o",
        invoice_id: "i",
        kind: "deposit",
        amount_cents: 20_000_00,
        received_on: "2026-11-22",
        bank_reference: "WIRE-1",
        funds_cleared_in_bank: true,
        recorded_by: "staff",
        recorded_at: "2026-11-22T00:00:00.000Z",
        corrects_id: null,
        created_at: "2026-11-22T00:00:00.000Z",
      },
      customer,
      vehicle,
      settings,
    };
    const pdf = await renderReceiptPdf(doc);
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    const text = Document.openDocument(pdf, "application/pdf").loadPage(0).toStructuredText("").asText();
    expect(text).toContain("Payment category");
    expect(text).not.toContain("Payment method");
  }, 60_000);
});
