import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { FormReferenceValue, PublicDestination } from "@/lib/db/types";

vi.mock("@/lib/enquiry-actions", () => ({ submitEnquiry: async () => ({}) }));

import { EnquiryForm } from "@/components/enquiry/EnquiryForm";

function reference(id: string, category: "country" | "port", name: string, parent_id: string | null): FormReferenceValue {
  return { id, category, name, parent_id, parent_category: category === "port" ? "country" : null, active: true,
    source_key: null, aliases: [], source_metadata: {}, created_at: "", updated_at: "" };
}

describe("quotation destination catalogue", () => {
  it("offers catalogue ports alongside existing shipping destinations without duplicating matching ports", () => {
    const destinations: PublicDestination[] = [{ id: "destination-1", country: "Nigeria", port: "Apapa", status: "open" }];
    const references = [
      reference("country-1", "country", "Nigeria", null),
      reference("country-2", "country", "Ghana", null),
      reference("port-1", "port", "Apapa", "country-1"),
      reference("port-2", "port", "Onne", "country-1"),
      reference("port-3", "port", "Tema", "country-2"),
    ];
    const html = renderToStaticMarkup(createElement(EnquiryForm, {
      kind: "quote_request", vehicleId: "vehicle-1", sourcePath: "/inventory/car",
      initialDestination: "destination-1", destinations, references,
    }));

    expect(html).toContain('aria-label="Search destination countries"');
    expect(html).toContain('aria-label="Search destination ports"');
    expect(html).toContain('value="destination-1"');
    expect(html).toContain('value="reference:port-2"');
    expect(html).not.toContain('value="reference:port-1"');
    expect(html).not.toContain('value="reference:port-3"');
    expect(html).toContain("Another country");
    expect(html).toContain("Another port");
  });
});
