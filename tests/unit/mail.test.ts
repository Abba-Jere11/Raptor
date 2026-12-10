import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { dedupeMailRecipientFields, isMailFolder, parseMailRecipients, safeMailFilename } from "@/lib/mail";
import { sanitizeMailHtml } from "@/lib/mail-content";
import { buildMailTimeline } from "@/lib/mail-reader";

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

  it("removes recipients duplicated across reply-all fields", () => {
    expect(dedupeMailRecipientFields(
      ["customer@example.com", "team@example.com"],
      ["TEAM@example.com", "other@example.com"],
      ["other@example.com"],
    )).toEqual({
      to: ["customer@example.com", "team@example.com"],
      cc: ["other@example.com"],
      bcc: [],
    });
  });

  it("keeps basic formatting but strips executable markup from rich email bodies", () => {
    const safeHtml = sanitizeMailHtml('<p><strong>Hello</strong></p><script>alert(1)</script><a href="javascript:alert(1)">link</a>');
    expect(safeHtml).toContain("<strong>Hello</strong>");
    expect(safeHtml).not.toContain("<script");
    expect(safeHtml).not.toContain("javascript:");
  });

  it("sanitizes filenames and accepts only known mail folders", () => {
    expect(safeMailFilename("C:\\private\\invoice:2026.pdf")).toBe("invoice_2026.pdf");
    expect(isMailFolder("starred")).toBe(true);
    expect(isMailFolder("inbox")).toBe(false);
  });

  it("orders recorded activity chronologically and suppresses duplicate provider notifications", () => {
    const timeline = buildMailTimeline({
      communications: [{
        id: "message-1",
        direction: "outbound",
        status: "sent",
        subject: "Re: Enquiry",
        from_email: "ceo@example.com",
        to_email: "customer@example.com",
        to_emails: ["customer@example.com"],
        sent_at: "2026-12-09T10:00:00.000Z",
        created_at: "2026-12-09T09:59:00.000Z",
        provider_id: "provider-1",
        text_body: "First paragraph.\n\nSecond paragraph.",
        error: null,
      }],
      notifications: [{
        id: "notification-1",
        at: "2026-12-09T10:00:00.000Z",
        subject: "Re: Enquiry",
        status: "sent",
        to_email: "customer@example.com",
        provider_id: "provider-1",
      }],
      enquiryEvents: [{
        id: "event-1",
        at: "2026-12-09T09:00:00.000Z",
        kind: "received",
        from_status: null,
        to_status: "new",
        note: null,
      }],
    });

    expect(timeline.map(({ title }) => title)).toEqual(["Enquiry received", "Re: Enquiry"]);
    expect(timeline[0]?.detail).toBe("New");
    expect(timeline[1]?.body).toBe("First paragraph.\n\nSecond paragraph.");
  });

  it("can omit the latest message when it is already displayed as the reader body", () => {
    const timeline = buildMailTimeline({
      communications: [{
        id: "latest",
        direction: "outbound",
        status: "sent",
        subject: "External",
        from_email: null,
        to_email: "customer@example.com",
        to_emails: ["customer@example.com"],
        sent_at: null,
        created_at: "2026-12-09T10:00:00.000Z",
        provider_id: null,
        text_body: "Displayed above",
        error: null,
      }],
      notifications: [],
      enquiryEvents: [],
      omitCommunicationId: "latest",
    });

    expect(timeline).toEqual([]);
  });

  it("uses explicit close confirmation for every mail composition mode", () => {
    const composer = readFileSync(
      resolve(process.cwd(), "src/app/ceo/emails/MailComposer.tsx"),
      "utf8",
    );

    expect(composer).not.toMatch(/setTimeout|setInterval|saveTimerRef/);
    expect(composer).toContain("Save this email as a draft?");
    expect(composer).toContain("You have an unsaved email. Would you like to save it before closing?");
    expect(composer).toContain('compose: "New Message"');
    expect(composer).toContain('reply: "Reply"');
    expect(composer).toContain('replyAll: "Reply All"');
    expect(composer).toContain('forward: "Forward"');
  });
});
