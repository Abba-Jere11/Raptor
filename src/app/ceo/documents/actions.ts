"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import type { DocumentTemplate, DocumentVersion, Json, OfficeDocument } from "@/lib/db/types";
import { BUSINESS_DOCUMENT_BUCKET, BUSINESS_DOCUMENT_MAX_BYTES, bytesMatchDeclaredType, isBusinessDocumentMime, normaliseBusinessMime } from "@/lib/documents/files";
import {
  buildProformaSnapshot,
  canTransition,
  commercialHandoff,
  missingAssociations,
  plainLetterBody,
  resolveLetterhead,
  typeKeyFromLabel,
  type AssociationKey,
  type DocumentLayout,
  type LetterBody,
} from "@/lib/documents/model";
import { renderOfficePdf, type OfficePdfInput } from "@/lib/pdf/OfficeDocumentPdf";
import { routes } from "@/lib/routes";
import { vehicleTitle } from "@/lib/quotes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isEmailAddress } from "@/lib/validation";

export type DocumentActionState = { error?: string; ok?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optionalUuid(form: FormData, key: AssociationKey) {
  const value = text(form, key);
  if (!value) return null;
  if (!UUID.test(value)) throw new Error(`Choose a valid ${key}.`);
  return value;
}

function refresh(paths: string[]) {
  for (const path of paths) revalidatePath(path);
}

async function activity(documentId: string, action: string, detail: Json, versionId?: string | null, communicationId?: string | null) {
  const { staff } = await requireStaff(["ceo"]);
  const supabase = await createClient();
  const { error } = await supabase.from("document_activity").insert({
    actor_id: staff.id,
    action,
    document_id: documentId,
    version_id: versionId ?? null,
    communication_id: communicationId ?? null,
    detail,
  });
  if (error) throw new Error(error.message);
}

function associations(form: FormData) {
  return {
    customer_id: optionalUuid(form, "customer"),
    vehicle_id: optionalUuid(form, "vehicle"),
    enquiry_id: optionalUuid(form, "enquiry"),
    quote_id: optionalUuid(form, "quote"),
    order_id: optionalUuid(form, "order"),
    payment_id: optionalUuid(form, "payment"),
    shipment_id: optionalUuid(form, "shipment"),
  };
}

function letterFromForm(form: FormData, template: DocumentTemplate | null): LetterBody {
  return {
    recipientName: text(form, "recipient_name"),
    recipientAddress: text(form, "recipient_address"),
    subject: text(form, "subject"),
    bodyText: plainLetterBody(text(form, "body")),
    signatoryName: text(form, "signatory_name") || template?.signatory_name || "",
    signatoryTitle: text(form, "signatory_title") || template?.signatory_title || "",
    closing: text(form, "closing") || template?.closing || "Yours sincerely,",
  };
}

export async function startLinkedDocument(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  await requireStaff(["ceo"]);
  const handoff = commercialHandoff(text(form, "type_key"));
  if (handoff === "quote") {
    const enquiryId = text(form, "enquiry");
    if (!UUID.test(enquiryId)) return { error: "Choose the enquiry this quotation belongs to." };
    const destination = text(form, "destination");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("create_quote", {
      p_enquiry_id: enquiryId,
      p_destination_id: destination && UUID.test(destination) ? destination : null,
    });
    if (error || !data) return { error: error?.message ?? "The quotation could not be opened." };
    redirect(routes.ceo.quote(data.id));
  }
  if (handoff === "invoice") {
    const orderId = text(form, "order");
    if (!UUID.test(orderId)) return { error: "Choose the order whose invoice you want to open." };
    const supabase = await createClient();
    const { data, error } = await supabase.from("orders").select("id").eq("id", orderId).maybeSingle();
    if (error || !data) return { error: "That order was not found. A commercial invoice is prepared on the order, after a quotation is accepted." };
    redirect(routes.ceo.order(orderId));
  }
  if (handoff === "receipt") {
    const orderId = text(form, "order");
    if (!UUID.test(orderId)) return { error: "Choose the order whose receipt you want to open." };
    const supabase = await createClient();
    const { data, error } = await supabase.from("receipts").select("id").eq("order_id", orderId).limit(1).maybeSingle();
    if (error) return { error: error.message };
    if (!data) return { error: "No receipt exists for that order. Record a cleared payment first. This screen does not create a payment or a receipt." };
    redirect(routes.ceo.order(orderId));
  }
  return { error: "Choose a quotation, invoice, or receipt." };
}

export async function createOfficeDocument(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const typeId = text(form, "type_id");
  if (!UUID.test(typeId)) return { error: "Choose a document type." };
  const supabase = await createClient();
  const { data: type, error: typeError } = await supabase.from("document_types").select("*").eq("id", typeId).maybeSingle();
  if (typeError || !type) return { error: typeError?.message ?? "That document type is not available." };
  if (type.workflow === "link" || type.workflow === "upload") return { error: "Use the matching workflow for this document type." };
  const title = text(form, "title");
  if (title.length < 2) return { error: "Enter a document title." };
  let links;
  try {
    links = associations(form);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Check the linked records." };
  }
  const missing = missingAssociations(type.requires, {
    customer: links.customer_id,
    vehicle: links.vehicle_id,
    enquiry: links.enquiry_id,
    quote: links.quote_id,
    order: links.order_id,
    payment: links.payment_id,
    shipment: links.shipment_id,
  });
  if (missing.length) return { error: `Link the required record: ${missing.join(", ")}.` };
  const { data: template } = type.layout_key
    ? await supabase.from("document_templates").select("*").eq("layout_key", type.layout_key).eq("active", true).maybeSingle()
    : { data: null };
  const body = type.layout_key === "letter"
    ? letterFromForm(form, template)
    : { bodyText: plainLetterBody(text(form, "body")), description: text(form, "description") };
  if (type.layout_key === "letter") {
    const letter = body as LetterBody;
    if (!letter.recipientName || !letter.subject || !letter.bodyText) return { error: "Enter the recipient, subject, and letter." };
  }
  const created = await supabase.from("documents").insert({
    title,
    category_id: type.category_id,
    type_id: type.id,
    origin: "generated",
    status: "draft",
    ...links,
    issue_date: text(form, "issue_date") || null,
    expiry_date: text(form, "expiry_date") || null,
    description: text(form, "description") || null,
    internal_notes: text(form, "notes") || null,
    created_by: staff.id,
    updated_by: staff.id,
  }).select("*").single();
  if (created.error || !created.data) return { error: created.error?.message ?? "The document could not be saved." };
  const version = await supabase.from("document_versions").insert({
    document_id: created.data.id,
    version_number: 1,
    status: "draft",
    body_snapshot: body as Json,
    template_id: template?.id ?? null,
    created_by: staff.id,
  }).select("id").single();
  if (version.error || !version.data) return { error: version.error?.message ?? "The draft version could not be saved." };
  const linked = await supabase.from("documents").update({
    current_version_id: version.data.id,
    draft_version_id: version.data.id,
  }).eq("id", created.data.id);
  if (linked.error) return { error: linked.error.message };
  await activity(created.data.id, "created", { title }, version.data.id);
  refresh([routes.ceo.documents, routes.ceo.documentsLibrary]);
  redirect(routes.ceo.document(created.data.id));
}

export async function uploadOfficeDocument(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const typeId = text(form, "type_id");
  const file = form.get("file");
  if (!UUID.test(typeId) || !(file instanceof File)) return { error: "Choose a document type and a file." };
  const stored = await readUpload(file);
  if (!("bytes" in stored)) return stored;
  const supabase = await createClient();
  const { data: type, error: typeError } = await supabase.from("document_types").select("*").eq("id", typeId).maybeSingle();
  if (typeError || !type) return { error: typeError?.message ?? "That document type is not available." };
  if (type.workflow === "link" || type.workflow === "generated") return { error: "This type is created in the document editor, not uploaded." };
  const title = text(form, "title") || file.name.replace(/\.[^.]+$/, "");
  if (title.length < 2) return { error: "Enter a document title." };
  let links;
  try {
    links = associations(form);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Check the linked records." };
  }
  const missing = missingAssociations(type.requires, {
    customer: links.customer_id,
    vehicle: links.vehicle_id,
    enquiry: links.enquiry_id,
    quote: links.quote_id,
    order: links.order_id,
    payment: links.payment_id,
    shipment: links.shipment_id,
  });
  if (missing.length) return { error: `Link the required record: ${missing.join(", ")}.` };
  const created = await supabase.from("documents").insert({
    title,
    category_id: type.category_id,
    type_id: type.id,
    origin: "upload",
    status: "available",
    ...links,
    expiry_date: text(form, "expiry_date") || null,
    description: text(form, "description") || null,
    internal_notes: text(form, "notes") || null,
    created_by: staff.id,
    updated_by: staff.id,
  }).select("id").single();
  if (created.error || !created.data) return { error: created.error?.message ?? "The upload could not be saved." };
  const versionId = randomUUID();
  const path = `${created.data.id}/${versionId}`;
  const admin = createAdminClient();
  const uploaded = await admin.storage.from(BUSINESS_DOCUMENT_BUCKET).upload(path, stored.bytes, { contentType: stored.mime, upsert: false });
  if (uploaded.error) {
    await supabase.from("documents").delete().eq("id", created.data.id).eq("status", "available");
    return { error: `Private storage rejected the file: ${uploaded.error.message}` };
  }
  const version = await supabase.from("document_versions").insert({
    id: versionId,
    document_id: created.data.id,
    version_number: 1,
    status: "issued",
    storage_path: path,
    mime_type: stored.mime,
    byte_size: stored.bytes.byteLength,
    sha256: stored.sha256,
    body_snapshot: { filename: stored.filename },
    issued_at: new Date().toISOString(),
    created_by: staff.id,
  }).select("id").single();
  if (version.error) {
    await admin.storage.from(BUSINESS_DOCUMENT_BUCKET).remove([path]);
    await supabase.from("documents").delete().eq("id", created.data.id);
    return { error: version.error.message };
  }
  const linked = await supabase.from("documents").update({ current_version_id: versionId, updated_by: staff.id }).eq("id", created.data.id);
  if (linked.error) return { error: linked.error.message };
  await activity(created.data.id, "uploaded", { filename: stored.filename, mime: stored.mime }, versionId);
  refresh([routes.ceo.documents, routes.ceo.documentsLibrary]);
  redirect(routes.ceo.document(created.data.id));
}

export async function saveDocumentDraft(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const id = text(form, "id");
  if (!UUID.test(id)) return { error: "The document could not be verified." };
  const supabase = await createClient();
  const loaded = await loadMutable(supabase, id);
  if (!("document" in loaded)) return loaded;
  const { document, type, version } = loaded;
  if (!version || version.status !== "draft") return { error: "There is no draft version to edit." };
  const { data: template } = type.layout_key
    ? await supabase.from("document_templates").select("*").eq("layout_key", type.layout_key).eq("active", true).maybeSingle()
    : { data: null };
  const body = type.layout_key === "letter" ? letterFromForm(form, template) : {
    ...(version.body_snapshot as Record<string, Json>),
    bodyText: plainLetterBody(text(form, "body")),
    description: text(form, "description"),
  };
  const versionUpdate = await supabase.from("document_versions").update({
    body_snapshot: body as Json,
    template_id: template?.id ?? version.template_id,
  }).eq("id", version.id).eq("status", "draft");
  if (versionUpdate.error) return { error: versionUpdate.error.message };
  const issued = await supabase.from("document_versions").select("id").eq("document_id", document.id).in("status", ["issued", "superseded"]).limit(1);
  if (issued.error) return { error: issued.error.message };
  if ((issued.data ?? []).length === 0) {
    let links;
    try {
      links = associations(form);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Check the linked records." };
    }
    const updated = await supabase.from("documents").update({
      title: text(form, "title") || document.title,
      ...links,
      issue_date: text(form, "issue_date") || null,
      expiry_date: text(form, "expiry_date") || null,
      description: text(form, "description") || null,
      internal_notes: text(form, "notes") || null,
      updated_by: staff.id,
    }).eq("id", document.id);
    if (updated.error) return { error: updated.error.message };
  } else {
    const notes = await supabase.from("documents").update({
      internal_notes: text(form, "notes") || null,
      updated_by: staff.id,
    }).eq("id", document.id);
    if (notes.error) return { error: notes.error.message };
  }
  await activity(document.id, "edited", { title: text(form, "title") || document.title }, version.id);
  refresh([routes.ceo.document(document.id), routes.ceo.documentsLibrary]);
  return { ok: "Draft saved." };
}

export async function changeDocumentStatus(form: FormData): Promise<void> {
  const { staff } = await requireStaff(["ceo"]);
  const id = text(form, "id");
  const next = text(form, "status");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { data: document, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error || !document) return;
  if (!canTransition(document.status, next, document.origin)) return;
  if ((document.status === "approved" || document.status === "sent" || document.status === "accepted" || document.status === "expired") && next === "issued") return;
  const updated = await supabase.from("documents").update({ status: next as OfficeDocument["status"], updated_by: staff.id }).eq("id", document.id).eq("status", document.status);
  if (updated.error) return;
  await activity(document.id, next, { from: document.status });
  refresh([routes.ceo.document(document.id), routes.ceo.documents, routes.ceo.documentsLibrary]);
  redirect(routes.ceo.document(document.id));
}

export async function issueOfficeDocument(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const id = text(form, "id");
  if (!UUID.test(id)) return { error: "The document could not be verified." };
  const supabase = await createClient();
  const { data: document, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error || !document) return { error: error?.message ?? "Document not found." };
  if (document.origin !== "generated" || !document.draft_version_id) return { error: "There is no draft to issue." };
  const [{ data: type }, { data: version }, { data: settings }, issuedLookup] = await Promise.all([
    supabase.from("document_types").select("*").eq("id", document.type_id).maybeSingle(),
    supabase.from("document_versions").select("*").eq("id", document.draft_version_id).maybeSingle(),
    supabase.from("site_settings").select("*").eq("singleton", true).maybeSingle(),
    supabase.from("document_versions").select("id").eq("document_id", document.id).in("status", ["issued", "superseded"]).limit(1),
  ]);
  if (!type || !version || version.status !== "draft") return { error: "The draft version is missing." };
  const correction = (issuedLookup.data ?? []).length > 0;
  if (!correction && document.status !== "approved") return { error: "Approve the draft before issuing it." };
  if (correction && !canTransition(document.status, "issued", "generated") && document.status !== "issued") {
    return { error: "This document cannot be issued again from its current status." };
  }
  const missing = missingAssociations(type.requires, {
    customer: document.customer_id,
    vehicle: document.vehicle_id,
    enquiry: document.enquiry_id,
    quote: document.quote_id,
    order: document.order_id,
    payment: document.payment_id,
    shipment: document.shipment_id,
  });
  if (missing.length) return { error: `Link the required record before issuing: ${missing.join(", ")}.` };
  const layout = (type.layout_key === "letter" || type.layout_key === "proforma" || type.layout_key === "agreement" || type.layout_key === "inspection" || type.layout_key === "generic")
    ? type.layout_key
    : "generic";
  const { data: template } = await supabase.from("document_templates").select("*").eq("layout_key", layout).eq("active", true).maybeSingle();
  const letterhead = resolveLetterhead(settings);
  const built = await buildIssueSnapshot(supabase, document, version, layout, type.key);
  if (!("snapshot" in built)) return built;
  const reason = text(form, "reason");
  if (correction && reason.length < 3) return { error: "Record why this version is being issued." };
  let reference = document.reference;
  if (!reference) {
    const numbered = await supabase.rpc("next_office_number", { p_kind: type.number_kind || "DOC" });
    if (numbered.error || !numbered.data) return { error: numbered.error?.message ?? "A document number could not be assigned." };
    reference = numbered.data;
  }
  const pdf = await renderOfficePdf({
    layout,
    title: document.title,
    reference,
    issueDate: document.issue_date ?? new Date().toISOString().slice(0, 10),
    draft: false,
    letterhead,
    letter: layout === "letter" ? built.letter : undefined,
    proforma: built.proforma,
    bodyText: built.bodyText,
    terms: template?.terms ?? null,
    closing: template?.closing ?? built.letter?.closing,
    signatoryName: built.letter?.signatoryName || template?.signatory_name,
    signatoryTitle: built.letter?.signatoryTitle || template?.signatory_title,
  });
  const path = `${document.id}/${version.id}.pdf`;
  const admin = createAdminClient();
  const uploaded = await admin.storage.from(BUSINESS_DOCUMENT_BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (uploaded.error) return { error: `The PDF could not be stored: ${uploaded.error.message}` };
  const sha256 = createHash("sha256").update(pdf).digest("hex");
  const versionUpdate = await supabase.from("document_versions").update({
    status: "issued",
    storage_path: path,
    mime_type: "application/pdf",
    byte_size: pdf.byteLength,
    sha256,
    body_snapshot: built.snapshot,
    letterhead_snapshot: letterhead as unknown as Json,
    template_id: template?.id ?? null,
    change_reason: correction ? reason : null,
    issued_at: new Date().toISOString(),
  }).eq("id", version.id).eq("status", "draft");
  if (versionUpdate.error) {
    await admin.storage.from(BUSINESS_DOCUMENT_BUCKET).remove([path]);
    return { error: versionUpdate.error.message };
  }
  if (document.current_version_id && document.current_version_id !== version.id) {
    await supabase.from("document_versions").update({ status: "superseded" }).eq("id", document.current_version_id).eq("status", "issued");
  }
  const documentUpdate = await supabase.from("documents").update({
    status: "issued",
    reference,
    issue_date: document.issue_date ?? new Date().toISOString().slice(0, 10),
    current_version_id: version.id,
    draft_version_id: null,
    updated_by: staff.id,
  }).eq("id", document.id);
  if (documentUpdate.error) return { error: documentUpdate.error.message };
  await activity(document.id, "issued", { reference, correction }, version.id);
  refresh([routes.ceo.document(document.id), routes.ceo.documents, routes.ceo.documentsLibrary]);
  return { ok: `Issued ${reference}.` };
}

export async function startDocumentRevision(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const id = text(form, "id");
  const reason = text(form, "reason");
  if (!UUID.test(id)) return { error: "The document could not be verified." };
  if (reason.length < 3) return { error: "Record why a new version is needed." };
  const supabase = await createClient();
  const { data: document, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error || !document) return { error: error?.message ?? "Document not found." };
  if (document.origin !== "generated") return { error: "Uploaded files are replaced with a new stored version." };
  if (document.draft_version_id) return { error: "A draft version is already open." };
  const { data: current } = await supabase.from("document_versions").select("*").eq("id", document.current_version_id ?? "").maybeSingle();
  if (!current || current.status !== "issued") return { error: "Issue the document before opening a correction." };
  const { data: latest } = await supabase.from("document_versions").select("version_number").eq("document_id", document.id).order("version_number", { ascending: false }).limit(1).maybeSingle();
  const created = await supabase.from("document_versions").insert({
    document_id: document.id,
    version_number: (latest?.version_number ?? current.version_number) + 1,
    status: "draft",
    body_snapshot: current.body_snapshot,
    supersedes_id: current.id,
    change_reason: reason,
    template_id: current.template_id,
    created_by: staff.id,
  }).select("id").single();
  if (created.error || !created.data) return { error: created.error?.message ?? "The new version could not be opened." };
  const linked = await supabase.from("documents").update({ draft_version_id: created.data.id, updated_by: staff.id }).eq("id", document.id);
  if (linked.error) return { error: linked.error.message };
  await activity(document.id, "version_opened", { reason }, created.data.id);
  refresh([routes.ceo.document(document.id)]);
  return { ok: "A new draft version is open. The issued PDF is unchanged." };
}

export async function replaceUploadedFile(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const id = text(form, "id");
  const reason = text(form, "reason");
  const file = form.get("file");
  if (!UUID.test(id) || !(file instanceof File)) return { error: "Choose the replacement file." };
  if (reason.length < 3) return { error: "Record why the file is being replaced." };
  const stored = await readUpload(file);
  if (!("bytes" in stored)) return stored;
  const supabase = await createClient();
  const { data: document, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error || !document) return { error: error?.message ?? "Document not found." };
  if (document.origin !== "upload" || document.status === "archived") return { error: "This file cannot be replaced." };
  const { data: latest } = await supabase.from("document_versions").select("*").eq("document_id", document.id).order("version_number", { ascending: false }).limit(1).maybeSingle();
  const versionId = randomUUID();
  const path = `${document.id}/${versionId}`;
  const admin = createAdminClient();
  const uploaded = await admin.storage.from(BUSINESS_DOCUMENT_BUCKET).upload(path, stored.bytes, { contentType: stored.mime, upsert: false });
  if (uploaded.error) return { error: uploaded.error.message };
  const created = await supabase.from("document_versions").insert({
    id: versionId,
    document_id: document.id,
    version_number: (latest?.version_number ?? 0) + 1,
    status: "issued",
    storage_path: path,
    mime_type: stored.mime,
    byte_size: stored.bytes.byteLength,
    sha256: stored.sha256,
    body_snapshot: { filename: stored.filename },
    supersedes_id: latest?.id ?? null,
    change_reason: reason,
    issued_at: new Date().toISOString(),
    created_by: staff.id,
  }).select("id").single();
  if (created.error) {
    await admin.storage.from(BUSINESS_DOCUMENT_BUCKET).remove([path]);
    return { error: created.error.message };
  }
  if (latest?.status === "issued") {
    await supabase.from("document_versions").update({ status: "superseded" }).eq("id", latest.id).eq("status", "issued");
  }
  const linked = await supabase.from("documents").update({ current_version_id: versionId, updated_by: staff.id }).eq("id", document.id);
  if (linked.error) return { error: linked.error.message };
  await activity(document.id, "version_created", { reason, filename: stored.filename }, versionId);
  refresh([routes.ceo.document(document.id)]);
  return { ok: "The new version is stored. The previous file is kept." };
}

export async function deleteDraftDocument(form: FormData) {
  await requireStaff(["ceo"]);
  const id = text(form, "id");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("documents").delete().eq("id", id).eq("status", "draft");
  if (error) return;
  refresh([routes.ceo.documents, routes.ceo.documentsLibrary]);
  redirect(routes.ceo.documentsLibrary);
}

export async function saveDocumentTemplate(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const id = text(form, "id");
  if (!UUID.test(id)) return { error: "The template could not be verified." };
  const supabase = await createClient();
  const { error } = await supabase.from("document_templates").update({
    name: text(form, "name"),
    terms: text(form, "terms") || null,
    closing: text(form, "closing") || null,
    signatory_name: text(form, "signatory_name") || null,
    signatory_title: text(form, "signatory_title") || null,
    updated_by: staff.id,
  }).eq("id", id);
  if (error) return { error: error.message };
  refresh([routes.ceo.documentTemplates]);
  return { ok: "Template saved. Issued documents keep the wording they were generated with." };
}

export async function saveLetterhead(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  const { staff } = await requireStaff(["ceo"]);
  const email = text(form, "public_email");
  const website = text(form, "website_url");
  if (email && !isEmailAddress(email)) return { error: "Enter a valid official email address." };
  if (website && !/^https:\/\/[^\s]+$/i.test(website)) return { error: "Enter the website as an https address." };
  const supabase = await createClient();
  const { error } = await supabase.from("site_settings").update({
    legal_name: text(form, "legal_name") || null,
    phone_display: text(form, "phone_display") || null,
    public_email: email || null,
    website_url: website || null,
    business_address: text(form, "business_address") || null,
    correspondence_address: text(form, "correspondence_address") || null,
    licence: text(form, "licence") || null,
    updated_by: staff.id,
  }).eq("singleton", true);
  if (error) return { error: error.message };
  refresh([routes.ceo.documentSettings]);
  return { ok: "Letterhead saved. New documents use it. Issued documents keep their original letterhead." };
}

export async function addDocumentType(_prev: DocumentActionState, form: FormData): Promise<DocumentActionState> {
  await requireStaff(["ceo"]);
  const label = text(form, "label");
  const categoryId = text(form, "category_id");
  const layout = text(form, "layout_key");
  const numberKind = text(form, "number_kind").toUpperCase();
  if (label.length < 2 || !UUID.test(categoryId)) return { error: "Choose a category and enter a type name." };
  if (numberKind && !/^[A-Z]{1,4}$/.test(numberKind)) return { error: "A number prefix is one to four letters." };
  const layoutKey = layout === "letter" || layout === "agreement" || layout === "inspection" || layout === "generic" ? layout : null;
  const workflow = layoutKey ? "either" : "upload";
  const supabase = await createClient();
  const { data: existing } = await supabase.from("document_types").select("sort_order").eq("category_id", categoryId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const keyBase = typeKeyFromLabel(label);
  const { error } = await supabase.from("document_types").insert({
    category_id: categoryId,
    key: `${keyBase}_${Date.now().toString(36)}`.slice(0, 40),
    label,
    layout_key: layoutKey,
    number_kind: numberKind || (layoutKey ? "DOC" : null),
    workflow,
    requires: [],
    sort_order: (existing?.sort_order ?? 0) + 10,
  });
  if (error) return { error: error.message };
  refresh([routes.ceo.documentSettings, routes.ceo.documentNew]);
  return { ok: "Document type added." };
}

async function readUpload(file: File): Promise<{ bytes: Buffer; mime: string; sha256: string; filename: string } | DocumentActionState> {
  if (!file.size || file.size > BUSINESS_DOCUMENT_MAX_BYTES) return { error: "Each file must be between 1 byte and 10 MB." };
  const mime = normaliseBusinessMime(file.type, file.name);
  if (!isBusinessDocumentMime(mime)) return { error: "Use a PDF, Word, Excel, JPEG, or PNG file." };
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytesMatchDeclaredType(mime, bytes, file.name)) return { error: "The file content does not match its declared type." };
  return { bytes, mime, sha256: createHash("sha256").update(bytes).digest("hex"), filename: file.name };
}

async function loadMutable(supabase: Awaited<ReturnType<typeof createClient>>, id: string): Promise<{ document: OfficeDocument; type: NonNullable<Awaited<ReturnType<typeof typeOf>>>; version: DocumentVersion | null } | DocumentActionState> {
  const { data: document, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error || !document) return { error: error?.message ?? "Document not found." };
  const type = await typeOf(supabase, document.type_id);
  if (!type) return { error: "Document type not found." };
  const versionId = document.draft_version_id;
  const { data: version } = versionId
    ? await supabase.from("document_versions").select("*").eq("id", versionId).maybeSingle()
    : { data: null };
  return { document, type, version: version ?? null };
}

async function typeOf(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const { data } = await supabase.from("document_types").select("*").eq("id", id).maybeSingle();
  return data;
}

async function buildIssueSnapshot(
  supabase: Awaited<ReturnType<typeof createClient>>,
  document: OfficeDocument,
  version: DocumentVersion,
  layout: DocumentLayout,
  typeKey: string,
): Promise<{ snapshot: Json; letter?: LetterBody; proforma?: OfficePdfInput["proforma"]; bodyText?: string } | DocumentActionState> {
  const body = (version.body_snapshot ?? {}) as Record<string, string>;
  if (layout === "letter") {
    const letter: LetterBody = {
      recipientName: body.recipientName ?? "",
      recipientAddress: body.recipientAddress ?? "",
      subject: body.subject ?? "",
      bodyText: body.bodyText ?? "",
      signatoryName: body.signatoryName ?? "",
      signatoryTitle: body.signatoryTitle ?? "",
      closing: body.closing ?? "Yours sincerely,",
    };
    if (!letter.recipientName || !letter.subject || !letter.bodyText) return { error: "The letter needs a recipient, subject, and body before it can be issued." };
    return { snapshot: letter as unknown as Json, letter, bodyText: letter.bodyText };
  }
  if (layout === "proforma") {
    if (!document.quote_id) return { error: "Link a quotation before issuing a proforma." };
    const [{ data: quote }, { data: lines }, { data: customer }, { data: vehicle }] = await Promise.all([
      supabase.from("quotes").select("id, number, customer_id, vehicle_id, valid_until, status").eq("id", document.quote_id).maybeSingle(),
      supabase.from("quote_lines").select("*").eq("quote_id", document.quote_id),
      supabase.from("customers").select("name").eq("id", document.customer_id ?? "").maybeSingle(),
      supabase.from("vehicles").select("year, make, model, trim").eq("id", document.vehicle_id ?? "").maybeSingle(),
    ]);
    if (!quote) return { error: "The linked quotation was not found." };
    const quoteCustomer = customer ?? (await supabase.from("customers").select("name").eq("id", quote.customer_id).maybeSingle()).data;
    const quoteVehicle = vehicle ?? (await supabase.from("vehicles").select("year, make, model, trim").eq("id", quote.vehicle_id).maybeSingle()).data;
    const proforma = buildProformaSnapshot({
      quoteId: quote.id,
      quoteNumber: quote.number,
      customerName: quoteCustomer?.name ?? "Customer",
      vehicleTitle: quoteVehicle ? vehicleTitle(quoteVehicle) : "Vehicle",
      validUntil: quote.valid_until,
      lines: lines ?? [],
    });
    return { snapshot: proforma as unknown as Json, proforma, bodyText: body.bodyText };
  }
  if (typeKey === "payment_confirmation") {
    if (!document.payment_id) return { error: "Link a cleared payment before issuing a payment confirmation." };
    const { data: payment } = await supabase.from("payments").select("id, amount_cents, received_on, bank_reference, funds_cleared_in_bank").eq("id", document.payment_id).maybeSingle();
    if (!payment) return { error: "The linked payment was not found." };
    if (!payment.funds_cleared_in_bank) return { error: "A payment confirmation can only refer to a payment that has already cleared." };
    const bodyText = [
      body.bodyText,
      `Recorded payment ${payment.id} of ${(payment.amount_cents / 100).toFixed(2)} USD, received ${payment.received_on}.`,
      payment.bank_reference ? `Bank reference ${payment.bank_reference}.` : "",
      "This document does not record a new payment.",
    ].filter(Boolean).join("\n\n");
    const snapshot = { bodyText, paymentId: payment.id, amountCents: payment.amount_cents, receivedOn: payment.received_on };
    return { snapshot, bodyText };
  }
  return { snapshot: { bodyText: body.bodyText ?? document.description ?? "", description: document.description ?? "" }, bodyText: body.bodyText || document.description || "" };
}

export async function searchDocumentsForMail(query: string) {
  await requireStaff(["ceo"]);
  const supabase = await createClient();
  const safe = query.trim().replace(/[%_,]/g, " ").replace(/\s+/g, "%").slice(0, 80);
  let request = supabase.from("documents").select("id, title, reference, current_version_id").order("created_at", { ascending: false }).limit(12);
  if (safe) request = request.or(`title.ilike.%${safe}%,reference.ilike.%${safe}%`);
  const { data, error } = await request;
  if (error || !data?.length) return [];
  const versionIds = data.map((row) => row.current_version_id).filter((id): id is string => Boolean(id));
  const { data: versions } = versionIds.length
    ? await supabase.from("document_versions").select("id, storage_path").in("id", versionIds)
    : { data: [] };
  const ready = new Set((versions ?? []).filter((version) => version.storage_path).map((version) => version.id));
  return data.filter((row) => row.current_version_id && ready.has(row.current_version_id)).map((row) => ({
    id: row.id,
    label: row.reference ?? row.title,
    details: row.title,
  }));
}
