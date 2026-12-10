import { isEmailAddress } from "@/lib/validation";

export function parseMailRecipients(value: string) {
  const addresses = [...new Set(value.split(/[;,\n]/).map((part) => part.trim().toLowerCase()).filter(Boolean))];
  if (addresses.length > 10) return { addresses: [], error: "Use no more than 10 recipients in each recipient field." };
  if (addresses.some((address) => address.length > 254 || !isEmailAddress(address))) {
    return { addresses: [], error: "One or more recipient email addresses are invalid." };
  }
  return { addresses, error: null };
}

export function dedupeMailRecipientFields(to: string[], cc: string[], bcc: string[]) {
  const seen = new Set<string>();
  const unique = (values: string[]) => values.filter((value) => {
    const normalized = value.toLowerCase();
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
  return { to: unique(to), cc: unique(cc), bcc: unique(bcc) };
}

export function safeMailFilename(value: string) {
  const base = value.split(/[\\/]/).pop()?.replace(/[^\w.\- ()]+/g, "_").trim().slice(0, 180);
  return base || "attachment";
}

export type MailFolder = "all" | "starred" | "snoozed" | "sent" | "drafts" | "archive" | "trash" | "spam";

export function isMailFolder(value: string | undefined): value is MailFolder {
  return value === "all" || value === "starred" || value === "snoozed" || value === "sent"
    || value === "drafts" || value === "archive" || value === "trash" || value === "spam";
}
