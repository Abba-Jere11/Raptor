export const BUSINESS_DOCUMENT_BUCKET = "business-documents";
export const BUSINESS_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const BUSINESS_DOCUMENT_MIMES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/jpeg",
  "image/png",
] as const;

export const MAIL_ATTACHMENT_MIMES = [
  ...BUSINESS_DOCUMENT_MIMES,
  "image/webp",
] as const;

export type BusinessDocumentMime = (typeof BUSINESS_DOCUMENT_MIMES)[number];
export type MailAttachmentMime = (typeof MAIL_ATTACHMENT_MIMES)[number];

const EXTENSION_MIME: Record<string, BusinessDocumentMime> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

export function isBusinessDocumentMime(value: string): value is BusinessDocumentMime {
  return (BUSINESS_DOCUMENT_MIMES as readonly string[]).includes(value);
}

export function isMailAttachmentMime(value: string): value is MailAttachmentMime {
  return (MAIL_ATTACHMENT_MIMES as readonly string[]).includes(value);
}

export function normaliseBusinessMime(mime: string, fileName: string): string {
  const clean = mime.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  const fromName = EXTENSION_MIME[extension];
  if ((!clean || clean === "application/octet-stream") && fromName) return fromName;
  return clean;
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((byte, index) => bytes[index] === byte);
}

function textAt(bytes: Uint8Array, start: number, end: number) {
  return new TextDecoder().decode(bytes.slice(start, end));
}

/** Confirms the file header matches the declared type. Office Open XML files share a zip header, so the extension must agree. */
export function bytesMatchDeclaredType(type: string, bytes: Uint8Array, fileName = "") {
  if (bytes.byteLength < 8) return false;
  if (type === "application/pdf") return textAt(bytes, 0, 5) === "%PDF-";
  if (type === "image/png") return startsWith(bytes, [137, 80, 78, 71, 13, 10, 26, 10]);
  if (type === "image/jpeg") return startsWith(bytes, [255, 216, 255]);
  if (type === "image/webp") return textAt(bytes, 0, 4) === "RIFF" && textAt(bytes, 8, 12) === "WEBP";
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  const ole = startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  const zip = startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
  if (type === "application/msword") return ole && extension === "doc";
  if (type === "application/vnd.ms-excel") return ole && extension === "xls";
  if (type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return zip && extension === "docx";
  if (type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") return zip && extension === "xlsx";
  return false;
}

export function previewKind(mime: string): "pdf" | "image" | "download" {
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/jpeg" || mime === "image/png") return "image";
  return "download";
}
