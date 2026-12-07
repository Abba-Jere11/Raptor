import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import type { MailAttachment } from "@/lib/db/types";
import { safeMailFilename } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isAllowedMimeType(type: string): type is MailAttachment["mime_type"] {
  return type === "application/pdf" || type === "image/jpeg" || type === "image/png" || type === "image/webp";
}

function bytesMatch(type: string, bytes: Uint8Array) {
  if (type === "application/pdf") return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  if (type === "image/png") return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  if (type === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === "image/webp") return new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF"
    && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
  return false;
}

export async function POST(request: Request) {
  const { staff } = await requireStaff(["ceo"]);
  const form = await request.formData();
  const draftId = String(form.get("draft_id") ?? "");
  const value = form.get("file");
  if (!UUID.test(draftId) || !(value instanceof File)) {
    return NextResponse.json({ error: "Choose a valid draft and attachment." }, { status: 400 });
  }
  if (!value.size || value.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Each attachment must be between 1 byte and 10 MB." }, { status: 413 });
  }

  const mimeType = value.type.toLowerCase();
  if (!isAllowedMimeType(mimeType)) {
    return NextResponse.json({ error: "Only PDF, JPEG, PNG and WebP files are supported." }, { status: 415 });
  }

  const bytes = new Uint8Array(await value.arrayBuffer());
  if (!bytesMatch(mimeType, bytes)) {
    return NextResponse.json({ error: "The file content does not match its declared file type." }, { status: 415 });
  }

  const admin = createAdminClient();
  const { data: draft, error: draftError } = await admin.from("mail_drafts").select("id")
    .eq("id", draftId).eq("created_by", staff.id).maybeSingle();
  if (draftError) return NextResponse.json({ error: `Could not verify draft: ${draftError.message}` }, { status: 500 });
  if (!draft) return NextResponse.json({ error: "Draft not found." }, { status: 404 });

  const filename = safeMailFilename(value.name);
  const path = `${staff.id}/${draft.id}/${randomUUID()}`;
  const upload = await admin.storage.from("mail-attachments").upload(path, Buffer.from(bytes), {
    contentType: mimeType,
    upsert: false,
  });
  if (upload.error) return NextResponse.json({ error: `Upload failed: ${upload.error.message}` }, { status: 500 });

  const inserted = await admin.from("mail_attachments").insert({
    created_by: staff.id,
    draft_id: draft.id,
    storage_path: path,
    filename,
    mime_type: mimeType,
    byte_size: bytes.byteLength,
    source_kind: "upload",
  }).select("id,filename,mime_type,byte_size").single();
  if (inserted.error) {
    const cleanup = await admin.storage.from("mail-attachments").remove([path]);
    const detail = cleanup.error ? ` Storage cleanup also failed: ${cleanup.error.message}` : "";
    return NextResponse.json({ error: `Attachment metadata could not be saved: ${inserted.error.message}.${detail}` }, { status: 500 });
  }
  return NextResponse.json({ attachment: inserted.data }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { staff } = await requireStaff(["ceo"]);
  let attachmentId = "";
  try {
    const body = await request.json() as { attachmentId?: unknown };
    attachmentId = typeof body.attachmentId === "string" ? body.attachmentId : "";
  } catch {
    return NextResponse.json({ error: "Send a valid attachment id." }, { status: 400 });
  }
  if (!UUID.test(attachmentId)) return NextResponse.json({ error: "Invalid attachment id." }, { status: 400 });

  const admin = createAdminClient();
  const { data: file, error } = await admin.from("mail_attachments")
    .select("id,storage_path").eq("id", attachmentId).eq("created_by", staff.id).not("draft_id", "is", null).maybeSingle();
  if (error) return NextResponse.json({ error: `Could not load attachment: ${error.message}` }, { status: 500 });
  if (!file) return NextResponse.json({ error: "Draft attachment not found." }, { status: 404 });

  const deleted = await admin.from("mail_attachments").delete().eq("id", file.id).select("id").maybeSingle();
  if (deleted.error) return NextResponse.json({ error: `Could not remove attachment: ${deleted.error.message}` }, { status: 500 });
  if (!deleted.data) return NextResponse.json({ error: "Attachment is no longer available." }, { status: 404 });
  const removed = await admin.storage.from("mail-attachments").remove([file.storage_path]);
  if (removed.error) return NextResponse.json({ error: `Attachment record removed, but private storage cleanup failed: ${removed.error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}
