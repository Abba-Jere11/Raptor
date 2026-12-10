import { describe, expect, it } from "vitest";
import { Document } from "mupdf";
import { STARTED_FIELD, botReason, parseEnquiry } from "@/lib/enquiries";
import { escapeHtml, MERGE_FIELDS, mergeText, renderEmail, renderManualEmail } from "@/lib/email/render";
import { formatMoney } from "@/lib/format";
import { renderQuotationPdf } from "@/lib/pdf/QuotationPdf";
import type { QuoteDocument } from "@/lib/quotes";
import { parseDollars, parsePercent, quoteTotals, responseTimer } from "@/lib/quotes";

describe("Milestone 6 email fields", () => {
  it("defines merge fields for order confirmation and progress updates", () => {
    expect(MERGE_FIELDS.order_confirmation).toContain("order_reference");
    expect(MERGE_FIELDS.order_confirmation).toContain("vehicle_title");
    expect(MERGE_FIELDS.order_status_update).toContain("order_status");
    expect(MERGE_FIELDS.order_status_update).toContain("update_message");
  });
});

describe("quoteTotals", () => {
  it("adds payable lines, subtracts discounts, and leaves local charges out of the total", () => {
    const totals = quoteTotals(
      [
        { kind: "vehicle", amount_cents: 100_000_00 },
        { kind: "ocean_freight", amount_cents: 2_500_00 },
        { kind: "discount", amount_cents: 500_00 },
      ],
      [{ estimate_cents: 3_000_00 }, { estimate_cents: null }],
    );
    expect(totals).toEqual({
      subtotalCents: 102_500_00,
      discountCents: 500_00,
      totalCents: 102_000_00,
      localEstimateCents: 3_000_00,
    });
  });

  it("calculates the reference vehicle, fee, and percentage discount exactly", () => {
    const totals = quoteTotals([
      { kind: "vehicle", amount_cents: 29_500_000, quantity: 1, unit_price_cents: 29_500_000 },
      { kind: "other", amount_cents: 550_000, quantity: 1, unit_price_cents: 550_000 },
      { kind: "insurance", amount_cents: 200_000, quantity: 1, unit_price_cents: 200_000 },
      { kind: "export_documents", amount_cents: 100_000, quantity: 1, unit_price_cents: 100_000 },
      {
        kind: "discount",
        amount_cents: 1_517_500,
        quantity: 1,
        unit_price_cents: 0,
        discount_percent_basis_points: 500,
      },
    ]);

    expect(totals).toEqual({
      subtotalCents: 30_350_000,
      discountCents: 1_517_500,
      totalCents: 28_832_500,
      localEstimateCents: 0,
    });
  });

  it("uses quantity times unit price, supports fixed discounts, and excludes local charges", () => {
    const withoutFee = quoteTotals([
      { kind: "vehicle", amount_cents: 29_500_000, quantity: 1, unit_price_cents: 29_500_000 },
    ]);
    const withFees = quoteTotals([
      { kind: "vehicle", amount_cents: 29_500_000, quantity: 1, unit_price_cents: 29_500_000 },
      { kind: "other", amount_cents: 600_000, quantity: 3, unit_price_cents: 200_000 },
      { kind: "discount", amount_cents: 125_050, quantity: 1, unit_price_cents: 125_050, discount_percent_basis_points: null },
    ], [{ estimate_cents: 4_000_000 }]);
    const afterRemovingFee = quoteTotals([
      { kind: "vehicle", amount_cents: 29_500_000, quantity: 1, unit_price_cents: 29_500_000 },
      { kind: "discount", amount_cents: 125_050, quantity: 1, unit_price_cents: 125_050, discount_percent_basis_points: null },
    ]);

    expect(withoutFee).toMatchObject({ subtotalCents: 29_500_000, discountCents: 0, totalCents: 29_500_000 });
    expect(withFees).toMatchObject({ subtotalCents: 30_100_000, discountCents: 125_050, totalCents: 29_974_950, localEstimateCents: 4_000_000 });
    expect(afterRemovingFee).toMatchObject({ subtotalCents: 29_500_000, totalCents: 29_374_950 });
  });

  it("parses percentage discounts exactly to basis points", () => {
    expect(parsePercent("5")).toBe(500);
    expect(parsePercent("5.25")).toBe(525);
    expect(parsePercent("100")).toBe(10000);
    expect(parsePercent("100.01")).toBeNull();
    expect(parsePercent("0")).toBeNull();
    expect(parsePercent("2.345")).toBeNull();
  });
});

describe("money and document helpers", () => {
  it("parses typed dollars into integer cents", () => {
    expect(parseDollars("4,200")).toBe(420_000);
    expect(parseDollars("4200.50")).toBe(420_050);
    expect(parseDollars("$1,250.5")).toBe(125_050);
    expect(parseDollars("12.345")).toBeNull();
    expect(parseDollars("90071992547409.92")).toBeNull();
    expect(parseDollars("90071992547409.91")).toBe(9007199254740991);
    expect(parseDollars("-10")).toBeNull();
    expect(parseDollars("")).toBeNull();
  });

  it("formats money without inventing cents unless asked", () => {
    expect(formatMoney({ cents: 199_900_00, currency: "USD" })).toBe("$199,900");
    expect(formatMoney({ cents: 199_900_50, currency: "USD" }, { cents: true })).toBe("$199,900.50");
  });

  it("describes the response timer honestly", () => {
    const created = "2026-11-10T10:00:00.000Z";
    expect(responseTimer(created, null, Date.parse("2026-11-10T13:00:00.000Z"))).toEqual({ label: "Waiting 3 h", late: false });
    expect(responseTimer(created, null, Date.parse("2026-11-11T12:00:00.000Z")).late).toBe(true);
    expect(responseTimer(created, "2026-11-10T10:40:00.000Z", Date.now())).toEqual({ label: "Answered in 40 min", late: false });
  });
});

describe("email merge", () => {
  it("escapes HTML and reports missing merge fields", () => {
    expect(escapeHtml(`A <b> & "c"`)).toBe("A &lt;b&gt; &amp; &quot;c&quot;");
    const missing = new Set<string>();
    expect(mergeText("Hello {{customer_name}} {{unknown}}", { customer_name: "<Sam>" }, missing)).toBe("Hello <Sam> ");
    expect([...missing]).toEqual(["unknown"]);
  });

  it("uses hosted logo and enquiry hero image URLs in the preview and outgoing HTML", () => {
    const rendered = renderEmail(
      { subject: "Enquiry", eyebrow: null, heading: "Received", body: "Hello.", button_label: null },
      {},
      { siteUrl: "https://raptors.example" },
    );

    expect(rendered.html).toContain('src="https://raptors.example/brand/lockup-light.png"');
    expect(rendered.html).toContain('background="https://raptors.example/email/enquiry-hero.jpg"');
    expect(rendered.html).toContain('src="https://raptors.example/brand/lockup-dark.png"');
  });

  it("includes wire and Zelle instructions only when payment details are provided", () => {
    const rendered = renderEmail(
      {
        subject: "Invoice",
        eyebrow: "Payment",
        heading: "Payment instructions",
        body: "Please make payment.",
        button_label: null,
      },
      { customer_name: "Sam" },
      {
        siteUrl: "https://raptors.example",
        paymentDetails: {
          accountName: "Raptors Auto Group LLC",
          bankName: "Bank of America, N.A.",
          accountNumber: "138136976352",
          routingNumber: "026009593",
          swiftCode: "BOFAUS3N",
          bankAddress: "222 Broadway, New York, NY 10038",
          zelleEmail: "thedoubleraptor@gmail.com",
          businessAddress: "3016 NE 140th St, Seattle, Washington 98125, USA",
          correspondenceAddress: "101 Skyline Dr, Arlington, Wisconsin, USA",
        },
      },
    );
    expect(rendered.html).toContain("138136976352");
    expect(rendered.html).toContain("026009593");
    expect(rendered.html).toContain("thedoubleraptor@gmail.com");
  });

  it("renders a branded email without executing the sample values as markup", () => {
    const rendered = renderEmail(
      {
        subject: "Quote {{quote_number}} for {{customer_name}}",
        eyebrow: "Quotation",
        heading: "Your quotation",
        body: "Total {{quote_total}}.\n\n<script>alert(1)</script>",
        button_label: null,
      },
      { quote_number: "Q-2026-0001", customer_name: "<Sam>", quote_total: "$1" },
      { siteUrl: "http://localhost:3000", footer: "Raptors Auto Group" },
    );
    expect(rendered.subject).toBe("Quote Q-2026-0001 for <Sam>");
    expect(rendered.html).toContain("&lt;Sam&gt;");
    expect(rendered.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(rendered.html).not.toContain("<script>alert(1)</script>");
    expect(rendered.html).toContain('src="http://localhost:3000/brand/lockup-light.png" alt="Raptors Auto Group"');
    expect(rendered.html).toContain("max-width:640px");
    expect(rendered.html).toContain("max-width:100%;height:auto");
    expect(rendered.text).toContain("Total $1.");
  });
});

describe("quotation email vehicle context", () => {
  it("includes vehicle reference, price, status, image and listing URL when supplied", () => {
    const rendered = renderEmail(
      {
        subject: "Quotation {{quote_number}}",
        eyebrow: "Quotation",
        heading: "Your quotation",
        body: "The vehicle is {{vehicle_title}}.",
        button_label: null,
      },
      {
        quote_number: "Q-2026-0001",
        vehicle_title: "2020 Sample Make Model",
        vehicle_reference: "RA-0001",
        vehicle_price: "$50,000",
        vehicle_status: "Available",
        vehicle_url: "https://raptors.example/inventory/sample",
        vehicle_image_url: "https://raptors.example/api/media/media-1?variant=email",
      },
      {
        siteUrl: "https://raptors.example",
        footer: "Raptors Auto Group",
        vehicleGalleryImages: [
          { url: "https://raptors.example/api/media/media-2?variant=email", alt: "Side profile" },
          { url: "https://raptors.example/api/media/media-3?variant=email", alt: "Interior" },
          { url: "https://raptors.example/api/media/media-4?variant=email", alt: "Extra photo is omitted" },
        ],
      },
    );

    expect(rendered.html).toContain("RA-0001");
    expect(rendered.html).toContain("$50,000 USD");
    expect(rendered.html).toContain("Available");
    expect(rendered.html).toContain("https://raptors.example/inventory/sample");
    expect(rendered.html).toContain("https://raptors.example/api/media/media-1?variant=email");
    expect(rendered.html).toContain("background-image:url('https://raptors.example/api/media/media-1?variant=email')");
    expect(rendered.html).toContain('href="https://raptors.example/inventory/sample"');
    expect(rendered.html).toContain('src="https://raptors.example/api/media/media-1?variant=email" alt="2020 Sample Make Model"');
    expect(rendered.html).toContain('alt="Side profile"');
    expect(rendered.html).toContain('alt="Interior"');
    expect(rendered.html).not.toContain("Extra photo is omitted");
  });

  it("omits a broken-image element when no primary photo exists", () => {
    const rendered = renderEmail(
      { subject: "Update", eyebrow: null, heading: "Vehicle update", body: "Hello.", button_label: null },
      { vehicle_title: "2020 Sample Make Model", vehicle_image_url: null },
      { siteUrl: "https://raptors.example" },
    );

    expect(rendered.html).not.toContain('src="https://raptors.example/api/media/');
    expect(rendered.html).toContain("2020 Sample Make Model");
  });
});

describe("manual email rendering", () => {
  it("renders escaped personalised text and a real vehicle block", () => {
    const rendered = renderManualEmail({
      customerName: "<Sam>",
      subject: "Vehicle <update>",
      message: "First line\n\nSecond <line>",
      siteUrl: "https://raptors.example",
      vehicleTitle: "2020 Sample Model",
      vehicleReference: "RA-0001",
      vehiclePrice: "$50,000",
      vehicleStatus: "Available",
      vehicleImageUrl: "https://raptors.example/api/media/media-1?variant=email",
      vehicleGalleryImages: [{ url: "https://raptors.example/api/media/media-2?variant=email", alt: "Interior" }],
      vehicleUrl: "https://raptors.example/inventory/sample",
    });

    expect(rendered.subject).toBe("Vehicle <update>");
    expect(rendered.html).toContain("&lt;Sam&gt;");
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("RA-0001");
    expect(rendered.html).toContain("https://raptors.example/api/media/media-1?variant=email");
    expect(rendered.html).toContain('href="https://raptors.example/inventory/sample"');
    expect(rendered.html).toContain('src="https://raptors.example/api/media/media-1?variant=email"');
    expect(rendered.html).toContain('alt="Interior"');
    expect(rendered.text).toContain("Second <line>");
  });

  it("omits the vehicle block when no vehicle is associated", () => {
    const rendered = renderManualEmail({
      customerName: "Sam",
      subject: "General reply",
      message: "Thank you for your message.",
      siteUrl: "https://raptors.example",
    });
    expect(rendered.html).not.toContain("View vehicle");
  });
});

describe("enquiry form guards", () => {
  it("rejects missing start and too-fast fills", () => {
    const now = 1_000_000;
    expect(botReason(new FormData(), now)).toBe("no-start");
    const fast = new FormData();
    fast.set(STARTED_FIELD, String(now - 500));
    expect(botReason(fast, now)).toBe("too-fast");
    const ok = new FormData();
    ok.set(STARTED_FIELD, String(now - 5_000));
    expect(botReason(ok, now)).toBeNull();
  });

  it("requires a destination for a quote request and a message for a general enquiry", () => {
    const base = new FormData();
    base.set("kind", "quote_request");
    base.set("name", "Sam Buyer");
    base.set("email", "sam@example.com");
    base.set("preferred", "email");
    base.set("vehicle_id", "b0000000-0000-0000-0000-000000000004");
    expect(parseEnquiry(base)).toMatchObject({ error: expect.stringMatching(/country and port/i), field: "destination" });
    base.set("destination_other", "Tema, Ghana");
    expect(parseEnquiry(base)).toMatchObject({ data: { kind: "quote_request", destinationOther: "Tema, Ghana" } });

    const enquiry = new FormData();
    enquiry.set("kind", "enquiry");
    enquiry.set("name", "Sam");
    enquiry.set("email", "sam@example.com");
    expect(parseEnquiry(enquiry)).toMatchObject({ error: expect.stringMatching(/subject/i), field: "subject" });
    enquiry.set("subject", "Sourcing a coupe");
    expect(parseEnquiry(enquiry)).toMatchObject({ error: expect.stringMatching(/how we can help/i), field: "message" });
  });
});

describe("quotation PDF", () => {
  it("renders a draft PDF buffer", async () => {
    const doc: QuoteDocument = {
      quote: {
        id: "q0000000-0000-0000-0000-000000000001",
        number: null,
        enquiry_id: null,
        customer_id: "c",
        vehicle_id: "v",
        destination_id: "d",
        shipping_method: "container",
        destination_confirmed_by: null,
        destination_confirmed_at: null,
        valid_until: "2026-11-24",
        not_included: "Import duty.",
        customer_note: null,
        status: "draft",
        revision: 1,
        previewed_revision: null,
        supersedes_id: null,
        prepared_by: null,
        sent_at: null,
        sent_by: null,
        sent_to: null,
        pdf_path: null,
        accepted_on: null,
        accepted_by: null,
        acceptance_method: null,
        acceptance_note: null,
        declined_at: null,
        declined_reason: null,
        invoice_status: null,
        created_at: "2026-11-10T00:00:00.000Z",
        updated_at: "2026-11-10T00:00:00.000Z",
      },
      lines: [
        { id: "l1", quote_id: "q", kind: "vehicle", label: "2020 Sample Make Model", amount_cents: 29_500_000, quantity: 1, unit_price_cents: 29_500_000, discount_percent_basis_points: null, currency: "USD", position: 0 },
        { id: "l2", quote_id: "q", kind: "ocean_freight", label: "Shipping & Handling", amount_cents: 550_000, quantity: 1, unit_price_cents: 550_000, discount_percent_basis_points: null, currency: "USD", position: 1 },
        { id: "l3", quote_id: "q", kind: "insurance", label: "Insurance", amount_cents: 200_000, quantity: 1, unit_price_cents: 200_000, discount_percent_basis_points: null, currency: "USD", position: 2 },
        { id: "l4", quote_id: "q", kind: "export_documents", label: "Documentation & Handling", amount_cents: 100_000, quantity: 1, unit_price_cents: 100_000, discount_percent_basis_points: null, currency: "USD", position: 3 },
        { id: "l5", quote_id: "q", kind: "discount", label: "Discount", amount_cents: 1_517_500, quantity: 1, unit_price_cents: 0, discount_percent_basis_points: 500, currency: "USD", position: 4 },
      ],
      local: [{ id: "c1", quote_id: "q", label: "Import duty", estimate_cents: null, currency: "USD", note: null, position: 0 }],
      customer: {
        id: "c",
        name: "Sample Customer",
        email: "sample@example.com",
        whatsapp: null,
        country: null,
        preferred_contact: "email",
        created_at: "",
        updated_at: "",
      },
      vehicle: {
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
        title_status: "clean",
        location: "Miami, FL",
        price_cents: 29_500_000,
        currency: "USD",
        status: "available",
        export_ready: true,
        is_mock: false,
        description: null,
        features: [],
        vehicle_condition: null,
        mileage_unit: "mi",
        horsepower: null,
        horsepower_unit: "hp",
        torque: null,
        torque_unit: "lb-ft",
        specifications: [],
        notes: null,
        version: 1,
        created_by: null,
        approved_by: null,
        approved_at: null,
        withdrawn_reason: null,
        created_at: "",
        updated_at: "",
      },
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
      settings: { legal_name: "Raptors Auto Group", licence: null, city: "Miami" },
      totals: { subtotalCents: 30_350_000, discountCents: 1_517_500, totalCents: 28_832_500, localEstimateCents: 0 },
    };
    const pdf = await renderQuotationPdf(doc, { draft: true });
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(1_000);
    const text = Document.openDocument(pdf, "application/pdf").loadPage(0).toStructuredText("").asText();
    expect(text).toContain("CUSTOMER DETAILS");
    expect(text).toContain("VEHICLE DETAILS");
    expect(text).toContain("SHIPPING DETAILS");
    expect(text).toContain("COST BREAKDOWN");
    expect(text).toContain("Payment & Terms");
    expect(text).toContain("Import duty");
    expect(text).toContain("$303,500.00");
    expect(text).toContain("$15,175.00");
    expect(text).toContain("$288,325.00");
  }, 60_000);
});
