import { describe, expect, it } from "vitest";
import { parseEnquiry } from "@/lib/enquiries";

function enquiryForm(subject: string, message: string) {
  const form = new FormData();
  form.set("kind", "enquiry");
  form.set("name", "Taylor Example");
  form.set("email", "taylor@example.com");
  form.set("subject", subject);
  form.set("message", message);
  if (subject === "Vehicle sourcing request") form.set("sourcing_request", "1");
  return form;
}

describe("parseEnquiry", () => {
  it("preserves ordinary enquiry messages without sourcing details", () => {
    const parsed = parseEnquiry(enquiryForm("General enquiry", "Please contact me."));
    expect("data" in parsed && parsed.data.message).toBe("Please contact me.");
  });

  it("keeps sourcing requirements separate from the complete customer message", () => {
    const message = "A".repeat(1200);
    const form = enquiryForm("Vehicle sourcing request", message);
    form.set("sourcing_make", "Mercedes-Benz");
    form.set("sourcing_model", "G-Class");
    form.set("sourcing_variant", "AMG G 63");
    form.set("sourcing_year", "2024 or newer");
    form.set("sourcing_budget", "$150,000 USD");
    form.set("sourcing_condition", "Pre-owned");
    form.set("sourcing_body_style", "SUV");
    form.set("sourcing_mileage", "Under 10,000 mi");
    form.set("sourcing_color", "Black exterior, cream interior");
    form.set("sourcing_destination", "Tema, Ghana");
    form.set("sourcing_timeframe", "Flexible");

    const parsed = parseEnquiry(form);
    expect("data" in parsed).toBe(true);
    if ("data" in parsed) {
      expect(parsed.data.message).toBe(message);
      expect(parsed.data.sourcingDetails).toEqual({
        make: "Mercedes-Benz",
        model: "G-Class",
        make_reference_id: null,
        model_reference_id: null,
        variant: "AMG G 63",
        year_preference: "2024 or newer",
        budget: "$150,000 USD",
        budget_max: null,
        budget_currency: null,
        condition: "Pre-owned",
        body_style: "SUV",
        mileage: "Under 10,000 mi",
        color: "Black exterior, cream interior",
        destination: "Tema, Ghana",
        destination_country: null,
        destination_port: null,
        destination_country_id: null,
        destination_port_id: null,
        timeframe: "Flexible",
      });
    }
  });

  it("accepts sourcing preferences without an additional message", () => {
    const form = enquiryForm("Vehicle sourcing request", "");
    form.set("sourcing_model", "G-Class");
    const parsed = parseEnquiry(form);
    expect("data" in parsed && parsed.data.message).toBeNull();
    expect("data" in parsed && parsed.data.sourcingDetails?.model).toBe("G-Class");
  });

  it("preserves manually entered makes and models separately from catalogue selections", () => {
    const form = enquiryForm("Vehicle sourcing request", "Details");
    form.set("sourcing_make", "  Unknown Coachbuilder  ");
    form.set("sourcing_model", "Custom model");
    const parsed = parseEnquiry(form);
    expect("data" in parsed && parsed.data.sourcingDetails).toMatchObject({
      make: "  Unknown Coachbuilder  ", model: "Custom model", make_reference_id: null, model_reference_id: null,
    });
    form.set("sourcing_model_id", "not-a-uuid");
    expect(parseEnquiry(form)).toMatchObject({ field: "sourcing_make" });
  });

  it("preserves approved reference names up to the catalogue limit", () => {
    const form = enquiryForm("Vehicle sourcing request", "Please contact me.");
    form.set("sourcing_make", "M".repeat(120));
    form.set("sourcing_model", "O".repeat(120));
    form.set("sourcing_body_style", "B".repeat(120));
    form.set("sourcing_condition", "C".repeat(120));
    const parsed = parseEnquiry(form);
    expect("data" in parsed && parsed.data.sourcingDetails).toMatchObject({
      make: "M".repeat(120),
      model: "O".repeat(120),
      body_style: "B".repeat(120),
      condition: "C".repeat(120),
    });
  });

  it("requires either sourcing requirements or a message", () => {
    const parsed = parseEnquiry(enquiryForm("Vehicle sourcing request", ""));
    expect(parsed).toMatchObject({ error: "Add a few vehicle requirements or a message.", field: "message" });
  });

  it("preserves the message and rejects oversized sourcing fields", () => {
    const form = enquiryForm("Vehicle sourcing request", "  Keep these spaces.\n");
    form.set("sourcing_variant", "x".repeat(81));
    expect(parseEnquiry(form)).toMatchObject({ field: "sourcing_variant" });
    form.set("sourcing_variant", "x".repeat(80));
    const parsed = parseEnquiry(form);
    expect("data" in parsed && parsed.data.message).toBe("  Keep these spaces.\n");
  });

  it("keeps contact page subjects separate from homepage sourcing", () => {
    const form = enquiryForm("Vehicle sourcing request", "Contact message");
    form.delete("sourcing_request");
    form.set("source_path", "/contact");
    const parsed = parseEnquiry(form);
    expect("data" in parsed && parsed.data.sourcingDetails).toBeNull();
  });

  it("validates phone preference and vehicle-specific enquiry context", () => {
    const form = enquiryForm("General enquiry", "Hello");
    form.set("preferred", "whatsapp");
    expect(parseEnquiry(form)).toMatchObject({ field: "whatsapp" });
    form.set("whatsapp", "-------");
    expect(parseEnquiry(form)).toMatchObject({ field: "whatsapp" });
    form.set("whatsapp", "+1 425 324 4669");
    expect("data" in parseEnquiry(form)).toBe(true);
    form.set("kind", "information");
    expect(parseEnquiry(form)).toHaveProperty("error");
  });

  it("preserves the selected country for a manually entered quotation port", () => {
    const form = enquiryForm("General enquiry", "Hello");
    form.set("kind", "quote_request");
    form.set("vehicle_id", "11111111-1111-4111-8111-111111111111");
    form.set("destination_country", "Ghana");
    form.set("destination_id", "other");
    expect(parseEnquiry(form)).toMatchObject({ field: "destination" });
    form.set("destination_other", "Tema");
    const parsed = parseEnquiry(form);
    expect("data" in parsed && parsed.data.destinationOther).toBe("Tema, Ghana");
    form.set("destination_other", "Tema, Ghana");
    const fullDestination = parseEnquiry(form);
    expect("data" in fullDestination && fullDestination.data.destinationOther).toBe("Tema, Ghana");
    form.set("destination_other", "T".repeat(120));
    expect(parseEnquiry(form)).toMatchObject({ field: "destination" });
  });

  it("validates sourcing budget and country/port details independently", () => {
    const form = enquiryForm("Vehicle sourcing request", "Details");
    form.set("sourcing_budget_max", "150000.50");
    expect(parseEnquiry(form)).toMatchObject({ field: "sourcing_budget_max" });
    form.set("sourcing_budget_currency", "usd");
    form.set("sourcing_country_id", "other");
    expect(parseEnquiry(form)).toMatchObject({ field: "sourcing_country_id" });
    form.set("sourcing_country", "Nigeria");
    form.set("sourcing_port_id", "other");
    form.set("sourcing_port", "  Lagos  ");
    const parsed = parseEnquiry(form);
    expect("data" in parsed && parsed.data.sourcingDetails).toMatchObject({
      budget_max: "150000.50", budget_currency: "USD", destination_country: "Nigeria", destination_port: "  Lagos  ",
    });
  });
});
