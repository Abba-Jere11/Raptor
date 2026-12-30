import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BodyTypeInput, RichDescriptionEditor, SearchableReferenceInput } from "@/app/admin/vehicles/VehicleListingFields";
import type { FormReferenceValue } from "@/lib/db/types";

const reference = (id: string, category: FormReferenceValue["category"], name: string): FormReferenceValue => ({
  id,
  category,
  name,
  parent_id: null,
  parent_category: null,
  active: true,
  source_key: null,
  aliases: [],
  source_metadata: {},
  created_at: "",
  updated_at: "",
});

describe("BodyTypeInput", () => {
  it("places body-style search in a collapsed disclosure below the dropdown", () => {
    const options: FormReferenceValue[] = [reference("body-sedan", "body", "Sedan")];

    const markup = renderToStaticMarkup(createElement(BodyTypeInput, {
      id: "vehicle-body-style",
      options,
      value: "",
      description: "",
    }));

    const selectIndex = markup.indexOf("<select");
    const detailsIndex = markup.indexOf("<details");
    const searchIndex = markup.indexOf('aria-label="Search body styles"');
    const detailsEndIndex = markup.indexOf("</details>");

    expect(selectIndex).toBeGreaterThanOrEqual(0);
    expect(detailsIndex).toBeGreaterThan(selectIndex);
    expect(searchIndex).toBeGreaterThan(detailsIndex);
    expect(searchIndex).toBeLessThan(detailsEndIndex);
    expect(markup).toContain("<summary class=\"cursor-pointer\">Search body styles</summary>");
    expect(markup).toContain('aria-label="Search body styles"');
    expect(markup).toContain('placeholder="Search body styles"');
  });

  it("keeps an active selected body style as a selectable option", () => {
    const markup = renderToStaticMarkup(createElement(BodyTypeInput, {
      id: "vehicle-body-style",
      options: [reference("body-sedan", "body", "Sedan")],
      value: "Sedan",
      description: "",
    }));

    expect(markup).toContain('<option value="Sedan" selected="">Sedan</option>');
  });
});

describe("RichDescriptionEditor", () => {
  it("keeps the stored description in the submitted field", () => {
    const markup = renderToStaticMarkup(createElement(RichDescriptionEditor, {
      value: "<div>Original listing wording.</div>",
    }));
    expect(markup).toContain("<textarea name=\"description\"");
    expect(markup).toContain("&lt;div&gt;Original listing wording.&lt;/div&gt;");
  });
});

describe("SearchableReferenceInput", () => {
  it.each([
    ["fuel", "Diesel"],
    ["transmission", "Automatic"],
    ["drivetrain", "All-wheel drive"],
  ] as const)("keeps the selected %s value as a selectable option", (category, value) => {
    const markup = renderToStaticMarkup(createElement(SearchableReferenceInput, {
      id: `vehicle-${category}`,
      name: category,
      label: category,
      placeholder: `Select ${category}`,
      options: [reference(`${category}-option`, category, value)],
      value,
    }));

    expect(markup).toContain(`<option value="${value}" selected="">${value}</option>`);
  });
});
