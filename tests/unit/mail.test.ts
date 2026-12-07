import { describe, expect, it } from "vitest";
import { isMailFolder, parseMailRecipients, safeMailFilename } from "@/lib/mail";

describe("Raptors Mail helpers", () => {
  it("normalizes and deduplicates recipient lists", () => {
    expect(parseMailRecipients(" Sales@Example.com; finance@example.com, sales@example.com ")).toEqual({
      addresses: ["sales@example.com", "finance@example.com"],
      error: null,
    });
  });

  it("rejects malformed or oversized recipient lists", () => {
    expect(parseMailRecipients("not-an-email").error).toMatch(/invalid/i);
    expect(parseMailRecipients(Array.from({ length: 11 }, (_, index) => `user${index}@example.com`).join(",")).error).toMatch(/10 recipients/i);
  });

  it("sanitizes filenames and accepts only known mail folders", () => {
    expect(safeMailFilename("C:\\private\\invoice:2026.pdf")).toBe("invoice_2026.pdf");
    expect(isMailFolder("starred")).toBe(true);
    expect(isMailFolder("inbox")).toBe(false);
  });
});
