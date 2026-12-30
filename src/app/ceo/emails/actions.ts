"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import type { MailAttachment, MailDraft } from "@/lib/db/types";
import { escapeHtml } from "@/lib/email/render";
import { customerEmailFooter, sendDirectCustomerEmail, type Attachment } from "@/lib/email/send";
import { dedupeMailRecipientFields, parseMailRecipients, safeMailFilename } from "@/lib/mail";
import { sanitizeMailHtml } from "@/lib/mail-content";
import { BUCKETS } from "@/lib/media/files";
import { ISSUED_BUCKET } from "@/lib/quote-document";
import { routes } from "@/lib/routes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type MailActionState = { ok?: string; error?: string; draftId?: string; conversationId?: string };
export type MailStateAction = "read" | "unread" | "star" | "unstar" | "snooze" | "unsnooze" | "archive" | "trash" | "spam" | "restore";
export type MailAttachmentSourceKind = "quotation" | "invoice" | "vehicle_image" | "business_document";
export type MailAttachmentSource = {
  id: string;
  kind: MailAttachmentSourceKind;
  label: string;
  details: string;
};
export type MailAttachmentResult = {
  error?: string;
  attachment?: { id: string; filename: string; mime_type: MailAttachment["mime_type"]; byte_size: number };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function attachMailRecordFile(
  draftId: string,
  sourceKind: MailAttachmentSourceKind,
  sourceRecordId: string,
): Promise<MailAttachmentResult> {
  const { staff } = await requireStaff(["ceo"]);
  if (!["quotation", "invoice", "vehicle_image", "business_document"].includes(sourceKind)) return { error: "Unsupported attachment source." };
  if (!UUID.test(draftId) || !UUID.test(sourceRecordId)) return { error: "The draft or record could not be verified." };
  const admin = createAdminClient();
  const { data: draft, error: draftError } = await admin.from("mail_drafts").select("id")
    .eq("id", draftId).eq("created_by", staff.id).maybeSingle();
  if (draftError) return { error: `Could not verify draft: ${draftError.message}` };
  if (!draft) return { error: "Draft not found." };

  let bucket: string;
  let storagePath: string;
  let filename: string;
  let mimeType: MailAttachment["mime_type"];
  if (sourceKind === "quotation") {
    const { data: quote, error } = await admin.from("quotes").select("id,number,pdf_path")
      .eq("id", sourceRecordId).maybeSingle();
    if (error) return { error: `Could not load quotation: ${error.message}` };
    if (!quote?.pdf_path) return { error: "The quotation has no issued PDF to attach." };
    bucket = ISSUED_BUCKET;
    storagePath = quote.pdf_path;
    filename = safeMailFilename(`${quote.number || "quotation"}.pdf`);
    mimeType = "application/pdf";
  } else if (sourceKind === "invoice") {
    const { data: invoice, error } = await admin.from("invoices").select("id,number,pdf_path")
      .eq("id", sourceRecordId).maybeSingle();
    if (error) return { error: `Could not load invoice: ${error.message}` };
    if (!invoice?.pdf_path) return { error: "The invoice has no issued PDF to attach." };
    bucket = ISSUED_BUCKET;
    storagePath = invoice.pdf_path;
    filename = safeMailFilename(`${invoice.number || "invoice"}.pdf`);
    mimeType = "application/pdf";
  } else if (sourceKind === "vehicle_image") {
    const { data: media, error } = await admin.from("vehicle_media")
      .select("id,vehicle_id,kind,status,visibility,mime_type,rendition_path,thumb_path")
      .eq("id", sourceRecordId).maybeSingle();
    if (error) return { error: `Could not load vehicle image: ${error.message}` };
    if (!media || media.kind !== "photo" || media.status !== "ready" || media.visibility !== "public") {
      return { error: "Only ready public inventory photos can be attached." };
    }
    const { data: vehicle, error: vehicleError } = await admin.from("vehicles").select("year,make,model,status")
      .eq("id", media.vehicle_id).maybeSingle();
    if (vehicleError) return { error: `Could not load vehicle: ${vehicleError.message}` };
    if (!vehicle || !["available", "reserved", "sold"].includes(vehicle.status)) {
      return { error: "The vehicle is not currently listed in the inventory." };
    }
    storagePath = media.rendition_path || media.thumb_path || "";
    if (!storagePath) return { error: "The vehicle image is not available." };
    const extension = storagePath.split(".").pop()?.toLowerCase();
    const normalizedMime = media.mime_type?.toLowerCase();
    if (extension === "png") mimeType = "image/png";
    else if (extension === "webp") mimeType = "image/webp";
    else if (extension === "jpg" || extension === "jpeg") mimeType = "image/jpeg";
    else if (normalizedMime === "image/jpeg" || normalizedMime === "image/png" || normalizedMime === "image/webp") mimeType = normalizedMime;
    else return { error: "The vehicle image format is not supported." };
    bucket = BUCKETS.renditions;
    filename = safeMailFilename(`vehicle-${vehicle.year}-${vehicle.make}-${vehicle.model}.${extension || "webp"}`);
  } else {
    const { data: officeDocument, error } = await admin.from("documents").select("id, title, reference, current_version_id, status")
      .eq("id", sourceRecordId).maybeSingle();
    if (error) return { error: `Could not load document: ${error.message}` };
    if (!officeDocument?.current_version_id) return { error: "That document has no file to attach." };
    const { data: version, error: versionError } = await admin.from("document_versions")
      .select("storage_path, mime_type, byte_size").eq("id", officeDocument.current_version_id).maybeSingle();
    if (versionError) return { error: `Could not load document file: ${versionError.message}` };
    if (!version?.storage_path || !version.mime_type) return { error: "Issue or upload the document before attaching it." };
    if (!["application/pdf", "image/jpeg", "image/png", "image/webp", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"].includes(version.mime_type)) {
      return { error: "This file type cannot be attached to email." };
    }
    bucket = "business-documents";
    storagePath = version.storage_path;
    mimeType = version.mime_type as MailAttachment["mime_type"];
    const extensionByMime: Record<string, string> = {
      "application/pdf": ".pdf",
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
      "application/msword": ".doc",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
      "application/vnd.ms-excel": ".xls",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    };
    filename = safeMailFilename(`${officeDocument.reference || officeDocument.title}${extensionByMime[mimeType] ?? ""}`);
  }

  const { data: file, error: downloadError } = await admin.storage.from(bucket).download(storagePath);
  if (downloadError || !file) return { error: `Could not read the record file: ${downloadError?.message ?? "file not found"}` };
  if (!file.size || file.size > 10 * 1024 * 1024) return { error: "The selected file must be between 1 byte and 10 MB." };
  const path = `${staff.id}/${draft.id}/${randomUUID()}`;
  const upload = await admin.storage.from("mail-attachments").upload(path, file, { contentType: mimeType, upsert: false });
  if (upload.error) return { error: `Private attachment copy failed: ${upload.error.message}` };
  const inserted = await admin.from("mail_attachments").insert({
    created_by: staff.id,
    draft_id: draft.id,
    storage_path: path,
    filename,
    mime_type: mimeType,
    byte_size: file.size,
    source_kind: sourceKind,
    source_record_id: sourceRecordId,
  }).select("id,filename,mime_type,byte_size").single();
  if (inserted.error) {
    const cleanup = await admin.storage.from("mail-attachments").remove([path]);
    return { error: `Attachment metadata could not be saved: ${inserted.error.message}${cleanup.error ? `; private storage cleanup failed: ${cleanup.error.message}` : ""}` };
  }
  revalidatePath(routes.ceo.mail);
  return { attachment: inserted.data };
}

export async function saveMailDraft(form: FormData): Promise<MailActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const admin = createAdminClient();
  const draftId = formText(form, "draft_id");
  if (draftId && !UUID.test(draftId)) return { error: "The draft could not be verified." };

  const to = parseMailRecipients(formText(form, "to"));
  const cc = parseMailRecipients(formText(form, "cc"));
  const bcc = parseMailRecipients(formText(form, "bcc"));
  const recipientError = to.error ?? cc.error ?? bcc.error;
  if (recipientError) return { error: recipientError };

  const recipients = dedupeMailRecipientFields(to.addresses, cc.addresses, bcc.addresses);
  const modeValue = formText(form, "compose_mode");
  if (modeValue && !["compose", "reply", "replyAll", "forward"].includes(modeValue)) {
    return { error: "Choose a valid email composition mode." };
  }
  const composeMode: MailDraft["compose_mode"] = modeValue === "reply" || modeValue === "replyAll" || modeValue === "forward"
    ? modeValue
    : "compose";
  const subject = formText(form, "subject");
  const textBody = String(form.get("message") ?? "");
  const htmlBody = sanitizeMailHtml(String(form.get("html_body") ?? ""));
  const inReplyTo = formText(form, "in_reply_to");
  const referencesHeader = formText(form, "references_header");
  if (subject.length > 200) return { error: "Keep the subject under 200 characters." };
  if (textBody.length > 30000) return { error: "Keep the message under 30,000 characters." };
  if (htmlBody.length > 200000) return { error: "Keep formatted message content under 200,000 characters." };
  if (/[\r\n]/.test(inReplyTo) || /[\r\n]/.test(referencesHeader)
    || inReplyTo.length > 998 || referencesHeader.length > 8000) {
    return { error: "Email threading information is invalid or too long." };
  }
  let enquiryId = formText(form, "enquiry_id") || null;
  if (enquiryId && !UUID.test(enquiryId)) return { error: "The enquiry context could not be verified." };
  let conversationId = formText(form, "conversation_id") || null;
  if (conversationId && !UUID.test(conversationId)) return { error: "The conversation context could not be verified." };

  let customerId: string | null = null;
  if (enquiryId) {
    const { data: conversation, error } = await admin.from("mail_conversations")
      .select("id,customer_id").eq("enquiry_id", enquiryId).maybeSingle();
    if (error) return { error: `Could not load the enquiry conversation: ${error.message}` };
    if (!conversation) return { error: "The enquiry conversation was not found." };
    if (conversationId && conversationId !== conversation.id) return { error: "The enquiry and conversation do not match." };
    conversationId = conversation.id;
    customerId = conversation.customer_id;
  } else if (conversationId) {
    const { data: conversation, error } = await admin.from("mail_conversations")
      .select("id,customer_id,enquiry_id").eq("id", conversationId).maybeSingle();
    if (error) return { error: `Could not load the conversation: ${error.message}` };
    if (!conversation) return { error: "The conversation could not be found." };
    customerId = conversation.customer_id;
    enquiryId = conversation.enquiry_id;
  }

  const record = {
    created_by: staff.id,
    mail_conversation_id: conversationId,
    enquiry_id: enquiryId,
    customer_id: customerId,
    compose_mode: composeMode,
    to_emails: recipients.to,
    cc_emails: recipients.cc,
    bcc_emails: recipients.bcc,
    subject,
    text_body: textBody,
    html_body: htmlBody,
    in_reply_to: inReplyTo || null,
    references_header: referencesHeader || null,
    updated_at: new Date().toISOString(),
  };
  const result = draftId
    ? await admin.from("mail_drafts").update(record).eq("id", draftId).eq("created_by", staff.id).select("id,updated_at").maybeSingle()
    : await admin.from("mail_drafts").insert(record).select("id,updated_at").single();
  const saveError = result.error;
  if (saveError) {
    const compositionColumns = ["compose_mode", "html_body", "in_reply_to", "references_header"];
    if (compositionColumns.some((column) => saveError.message.includes(`'${column}' column`))) {
      return {
        error: "Draft saving is unavailable because the connected database does not expose the rich-composition columns. Apply migration 20261209100000_raptors_mail_rich_composition.sql and refresh the schema cache, then retry. This message remains open.",
      };
    }
    return { error: `The draft could not be saved: ${saveError.message}` };
  }
  if (!result.data) return { error: "The draft no longer exists or is not available to your account." };
  revalidatePath(routes.ceo.mail);
  return { draftId: result.data.id, ok: "Draft saved." };
}

export async function deleteMailDraft(id: string): Promise<MailActionState> {
  const { staff } = await requireStaff(["ceo"]);
  if (!UUID.test(id)) return { error: "The draft could not be verified." };
  const admin = createAdminClient();
  const { data: files, error: filesError } = await admin.from("mail_attachments").select("id,storage_path")
    .eq("draft_id", id).eq("created_by", staff.id);
  if (filesError) return { error: `Could not load draft attachments: ${filesError.message}` };
  const deleted = await admin.from("mail_drafts").delete().eq("id", id).eq("created_by", staff.id).select("id").maybeSingle();
  if (deleted.error) return { error: `The draft could not be deleted: ${deleted.error.message}` };
  if (!deleted.data) return { error: "The draft could not be found." };
  if (files?.length) {
    const removed = await admin.storage.from("mail-attachments").remove(files.map((file) => file.storage_path));
    if (removed.error) return { error: `Draft deleted, but private attachment cleanup failed: ${removed.error.message}` };
  }
  revalidatePath(routes.ceo.mail);
  return { ok: "Draft discarded." };
}

export async function setMailConversationState(
  conversationId: string,
  action: MailStateAction,
): Promise<MailActionState> {
  const { staff } = await requireStaff(["ceo"]);
  if (!["read", "unread", "star", "unstar", "snooze", "unsnooze", "archive", "trash", "spam", "restore"].includes(action)) {
    return { error: "Unsupported mail action." };
  }
  if (!UUID.test(conversationId)) return { error: "The conversation could not be verified." };
  const admin = createAdminClient();
  const { data: conversation, error: conversationError } = await admin.from("mail_conversations")
    .select("id").eq("id", conversationId).maybeSingle();
  if (conversationError) return { error: `Could not load conversation: ${conversationError.message}` };
  if (!conversation) return { error: "The conversation could not be found." };

  const { data: current, error: stateError } = await admin.from("mail_conversation_states")
    .select("*").eq("mail_conversation_id", conversationId).eq("staff_id", staff.id).maybeSingle();
  if (stateError) return { error: `Could not load mail state: ${stateError.message}` };

  const now = new Date().toISOString();
  const state = {
    is_read: current?.is_read ?? false,
    is_starred: current?.is_starred ?? false,
    snoozed_until: current?.snoozed_until ?? null,
    archived_at: current?.archived_at ?? null,
    trashed_at: current?.trashed_at ?? null,
    spam_at: current?.spam_at ?? null,
  };
  switch (action) {
    case "read": state.is_read = true; break;
    case "unread": state.is_read = false; break;
    case "star": state.is_starred = true; break;
    case "unstar": state.is_starred = false; break;
    case "snooze": state.snoozed_until = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); break;
    case "unsnooze": state.snoozed_until = null; break;
    case "archive": state.archived_at = now; state.trashed_at = null; state.spam_at = null; state.snoozed_until = null; break;
    case "trash": state.trashed_at = now; state.archived_at = null; state.spam_at = null; state.snoozed_until = null; break;
    case "spam": state.spam_at = now; state.archived_at = null; state.trashed_at = null; state.snoozed_until = null; break;
    case "restore":
      state.archived_at = null;
      state.trashed_at = null;
      state.spam_at = null;
      state.snoozed_until = null;
      break;
  }
  const { error } = await admin.from("mail_conversation_states").upsert({
    mail_conversation_id: conversationId,
    staff_id: staff.id,
    ...state,
    updated_at: now,
  }, { onConflict: "mail_conversation_id,staff_id" });
  if (error) return { error: `The mail action could not be saved: ${error.message}` };
  revalidatePath(routes.ceo.mail);
  return { ok: "Mail state saved." };
}

async function finalizeSentDraft(
  admin: ReturnType<typeof createAdminClient>,
  staffId: string,
  draftId: string,
  communicationId: string,
  conversationId: string,
  subject: string,
  sentAt: string,
) {
  const { data: draft, error: draftError } = await admin.from("mail_drafts").select("id")
    .eq("id", draftId).eq("created_by", staffId).maybeSingle();
  if (draftError) return { error: `Email was sent, but draft state could not be checked: ${draftError.message}` };
  if (draft) {
    const transferred = await admin.from("mail_attachments").update({
      draft_id: null,
      communication_id: communicationId,
    }).eq("draft_id", draftId).eq("created_by", staffId);
    if (transferred.error) return { error: `Email was sent, but attachment history could not be recorded: ${transferred.error.message}` };
  }
  const conversationUpdate = await admin.from("mail_conversations").update({ subject, updated_at: sentAt })
    .eq("id", conversationId);
  if (conversationUpdate.error) return { error: `Email was sent, but conversation could not be updated: ${conversationUpdate.error.message}` };
  const { data: currentState, error: stateError } = await admin.from("mail_conversation_states").select("is_starred")
    .eq("mail_conversation_id", conversationId).eq("staff_id", staffId).maybeSingle();
  if (stateError) return { error: `Email was sent, but mailbox state could not be loaded: ${stateError.message}` };
  const readUpdate = await admin.from("mail_conversation_states").upsert({
    mail_conversation_id: conversationId,
    staff_id: staffId,
    is_read: true,
    is_starred: currentState?.is_starred ?? false,
    snoozed_until: null,
    archived_at: null,
    trashed_at: null,
    spam_at: null,
    updated_at: sentAt,
  }, { onConflict: "mail_conversation_id,staff_id" });
  if (readUpdate.error) return { error: `Email was sent, but mailbox state could not be updated: ${readUpdate.error.message}` };
  if (draft) {
    const deleted = await admin.from("mail_drafts").delete().eq("id", draftId).eq("created_by", staffId);
    if (deleted.error) return { error: `Email was sent, but the sent draft could not be cleared: ${deleted.error.message}` };
  }
  return {};
}

export async function sendMailDraft(id: string): Promise<MailActionState> {
  const { staff } = await requireStaff(["ceo"]);
  if (!UUID.test(id)) return { error: "The draft could not be verified." };
  const admin = createAdminClient();
  const idempotencyKey = `mail-compose:${id}`;
  const { data: existing, error: existingError } = await admin.from("customer_communications")
    .select("id,status,mail_conversation_id,subject,sent_at").eq("idempotency_key", idempotencyKey).maybeSingle();
  if (existingError) return { error: `Could not verify send status: ${existingError.message}` };
  if (existing?.status === "sent") {
    if (existing.mail_conversation_id) {
      const finalized = await finalizeSentDraft(
        admin,
        staff.id,
        id,
        existing.id,
        existing.mail_conversation_id,
        existing.subject,
        existing.sent_at ?? new Date().toISOString(),
      );
      if (finalized.error) return finalized;
    }
    revalidatePath(routes.ceo.mail);
    return { ok: "This draft was already sent.", conversationId: existing.mail_conversation_id ?? undefined };
  }
  if (existing?.status === "pending") return { error: "This email is already being sent. Check again shortly." };

  const { data: draft, error: draftError } = await admin.from("mail_drafts").select("*")
    .eq("id", id).eq("created_by", staff.id).maybeSingle();
  if (draftError) return { error: `Could not load draft: ${draftError.message}` };
  if (!draft) return { error: "The draft could not be found." };
  if (!draft.to_emails.length) return { error: "Add at least one valid To recipient before sending." };
  if (!draft.subject.trim()) return { error: "Add a subject before sending." };
  if (!draft.text_body.trim()) return { error: "Write a message before sending." };

  const { data: attachments, error: attachmentError } = await admin.from("mail_attachments")
    .select("*").eq("draft_id", draft.id).eq("created_by", staff.id).order("created_at");
  if (attachmentError) return { error: `Could not load attachments: ${attachmentError.message}` };
  const files: Attachment[] = [];
  let totalBytes = 0;
  for (const attachment of attachments ?? []) {
    totalBytes += attachment.byte_size;
    if (totalBytes > 20 * 1024 * 1024) return { error: "Combined attachments must be 20 MB or smaller." };
    const { data, error } = await admin.storage.from("mail-attachments").download(attachment.storage_path);
    if (error || !data) return { error: `Could not read ${attachment.filename}: ${error?.message ?? "file not found"}` };
    files.push({
      filename: safeMailFilename(attachment.filename),
      content: Buffer.from(await data.arrayBuffer()),
      contentType: attachment.mime_type,
    });
  }

  let conversationId = draft.mail_conversation_id;
  if (draft.enquiry_id) {
    const { data: conversation, error } = await admin.from("mail_conversations")
      .select("id").eq("enquiry_id", draft.enquiry_id).maybeSingle();
    if (error) return { error: `Could not load the enquiry conversation: ${error.message}` };
    if (!conversation) return { error: "The enquiry conversation could not be found." };
    conversationId = conversation.id;
  }
  if (!conversationId) {
    let customerId = draft.customer_id;
    if (!customerId) {
      const { data: customer, error } = await admin.from("customers").select("id")
        .eq("email", draft.to_emails[0]).maybeSingle();
      if (error) return { error: `Could not match an existing customer: ${error.message}` };
      customerId = customer?.id ?? null;
    }
    const created = await admin.from("mail_conversations").insert({
      customer_id: customerId,
      enquiry_id: null,
      subject: draft.subject,
      created_by: staff.id,
    }).select("id").single();
    if (created.error) return { error: `Could not create conversation: ${created.error.message}` };
    conversationId = created.data.id;
  }
  const linkedDraft = await admin.from("mail_drafts").update({ mail_conversation_id: conversationId })
    .eq("id", draft.id).eq("created_by", staff.id);
  if (linkedDraft.error) return { error: `Could not link the draft to its conversation: ${linkedDraft.error.message}` };

  const signature = draft.compose_mode === "reply" || draft.compose_mode === "replyAll"
    ? await customerEmailFooter()
    : "";
  const text = signature ? `${draft.text_body}\n\n--\n${signature}` : draft.text_body;
  const bodyHtml = draft.html_body ? sanitizeMailHtml(draft.html_body) : escapeHtml(draft.text_body).replace(/\r?\n/g, "<br>");
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#24272b;line-height:1.6"><div>${bodyHtml}</div>${signature ? `<div style="margin-top:24px;color:#68717b;font-size:12px">--<br>${escapeHtml(signature)}</div>` : ""}</body></html>`;
  const fromEmail = process.env.EMAIL_FROM ?? "no-reply@raptors.local";
  const pending = existing
    ? await admin.from("customer_communications").update({
        status: "pending",
        to_email: draft.to_emails[0],
        to_emails: draft.to_emails,
        cc_emails: draft.cc_emails,
        bcc_emails: draft.bcc_emails,
        subject: draft.subject,
        text_body: text,
        html_body: html,
        in_reply_to: draft.in_reply_to,
        references_header: draft.references_header,
        mail_conversation_id: conversationId,
        error: null,
        sent_at: null,
      }).eq("id", existing.id).eq("status", "failed").select("id").maybeSingle()
    : await admin.from("customer_communications").insert({
        kind: "manual_reply",
        status: "pending",
        enquiry_id: draft.enquiry_id,
        mail_conversation_id: conversationId,
        to_email: draft.to_emails[0],
        to_emails: draft.to_emails,
        cc_emails: draft.cc_emails,
        bcc_emails: draft.bcc_emails,
        from_email: fromEmail,
        direction: "outbound",
        in_reply_to: draft.in_reply_to,
        references_header: draft.references_header,
        subject: draft.subject,
        text_body: text,
        html_body: html,
        provider: "none",
        sent_by: staff.id,
        idempotency_key: idempotencyKey,
      }).select("id").single();
  if (pending.error || !pending.data) {
    return { error: pending.error?.code === "23505" ? "This email is already being sent." : `Could not record email: ${pending.error?.message ?? "state changed"}` };
  }

  const delivered = await sendDirectCustomerEmail({
    to: draft.to_emails,
    cc: draft.cc_emails,
    bcc: draft.bcc_emails,
    subject: draft.subject,
    html,
    text,
    attachments: files,
    headers: {
      ...(draft.in_reply_to ? { "In-Reply-To": draft.in_reply_to } : {}),
      ...(draft.references_header ? { References: draft.references_header } : {}),
    },
  });
  const sentAt = new Date().toISOString();
  const update = await admin.from("customer_communications").update(delivered.status === "sent"
    ? { status: "sent", provider: delivered.provider, provider_id: delivered.providerId ?? null, sent_at: sentAt, error: null }
    : { status: "failed", provider: delivered.provider, provider_id: null, sent_at: null, error: delivered.error ?? "Email delivery failed" })
    .eq("id", pending.data.id);
  if (update.error) return { error: `Delivery outcome could not be recorded: ${update.error.message}` };
  if (delivered.status === "failed") return { error: `Email was not sent: ${delivered.error ?? "delivery failed"}` };

  const finalized = await finalizeSentDraft(admin, staff.id, draft.id, pending.data.id, conversationId, draft.subject, sentAt);
  if (finalized.error) return finalized;
  const officeAttachments = (attachments ?? []).filter((file) => file.source_kind === "business_document" && file.source_record_id);
  if (officeAttachments.length) {
    const supabase = await createClient();
    for (const file of officeAttachments) {
      await supabase.from("document_activity").insert({
        actor_id: staff.id,
        action: "emailed",
        document_id: file.source_record_id!,
        communication_id: pending.data.id,
        detail: { to: draft.to_emails, subject: draft.subject },
      });
      await supabase.from("documents").update({ status: "sent", updated_by: staff.id }).eq("id", file.source_record_id!).eq("status", "issued");
    }
    revalidatePath(routes.ceo.documents);
  }
  revalidatePath(routes.ceo.mail);
  return { ok: "Email sent and saved to Sent.", conversationId };
}
