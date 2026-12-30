import { getStaff } from "@/lib/auth";
import { BUSINESS_DOCUMENT_BUCKET } from "@/lib/documents/files";
import type { LetterBody, Letterhead, ProformaSnapshot } from "@/lib/documents/model";
import { resolveLetterhead, buildProformaSnapshot } from "@/lib/documents/model";
import { renderOfficePdf } from "@/lib/pdf/OfficeDocumentPdf";
import { vehicleTitle } from "@/lib/quotes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff || staff.role !== "ceo" || staff.status !== "active") return new Response("Not allowed", { status: 403 });
  const { id } = await params;
  const previewDraft = new URL(request.url).searchParams.get("draft") === "1";
  const supabase = await createClient();
  const { data: document } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (!document) return new Response("Not found", { status: 404 });
  const [{ data: type }, { data: current }, { data: settings }] = await Promise.all([
    supabase.from("document_types").select("layout_key, key").eq("id", document.type_id).maybeSingle(),
    supabase.from("document_versions").select("*").eq("id", document.current_version_id ?? "").maybeSingle(),
    supabase.from("site_settings").select("*").eq("singleton", true).maybeSingle(),
  ]);
  if (!previewDraft && current?.storage_path && current.mime_type === "application/pdf") {
    const { data, error } = await createAdminClient().storage.from(BUSINESS_DOCUMENT_BUCKET).download(current.storage_path);
    if (error || !data) return new Response("The stored PDF could not be read", { status: 500 });
    return pdfResponse(Buffer.from(await data.arrayBuffer()), document.reference ?? document.title);
  }
  const layout = type?.layout_key;
  if (layout !== "letter" && layout !== "proforma" && layout !== "agreement" && layout !== "inspection" && layout !== "generic") {
    return new Response("This document has no PDF preview.", { status: 404 });
  }
  const { data: draft } = document.draft_version_id
    ? await supabase.from("document_versions").select("*").eq("id", document.draft_version_id).maybeSingle()
    : { data: current };
  const version = draft ?? current;
  if (!version) return new Response("Not found", { status: 404 });
  const { data: template } = await supabase.from("document_templates").select("*").eq("layout_key", layout).eq("active", true).maybeSingle();
  const storedHead = version.letterhead_snapshot as Letterhead | null;
  const letterhead = storedHead?.legalName ? storedHead : resolveLetterhead(settings);
  const body = (version.body_snapshot ?? {}) as Partial<LetterBody> & Partial<ProformaSnapshot> & { bodyText?: string };
  let proforma = layout === "proforma" && body.lines ? body as ProformaSnapshot : undefined;
  if (layout === "proforma" && !proforma && document.quote_id) {
    const [{ data: quote }, { data: lines }] = await Promise.all([
      supabase.from("quotes").select("id, number, customer_id, vehicle_id, valid_until").eq("id", document.quote_id).maybeSingle(),
      supabase.from("quote_lines").select("*").eq("quote_id", document.quote_id),
    ]);
    if (quote) {
      const [{ data: customer }, { data: vehicle }] = await Promise.all([
        supabase.from("customers").select("name").eq("id", quote.customer_id).maybeSingle(),
        supabase.from("vehicles").select("year, make, model, trim").eq("id", quote.vehicle_id).maybeSingle(),
      ]);
      proforma = buildProformaSnapshot({
        quoteId: quote.id,
        quoteNumber: quote.number,
        customerName: customer?.name ?? "Customer",
        vehicleTitle: vehicle ? vehicleTitle(vehicle) : "Vehicle",
        validUntil: quote.valid_until,
        lines: lines ?? [],
      });
    }
  }
  let bodyText = body.bodyText ?? document.description ?? "";
  if (type?.key === "payment_confirmation" && document.payment_id && version.status === "draft") {
    const { data: payment } = await supabase.from("payments").select("id, amount_cents, received_on, bank_reference, funds_cleared_in_bank").eq("id", document.payment_id).maybeSingle();
    if (payment?.funds_cleared_in_bank) {
      bodyText = [
        bodyText,
        `Recorded payment ${payment.id} of ${(payment.amount_cents / 100).toFixed(2)} USD, received ${payment.received_on}.`,
        payment.bank_reference ? `Bank reference ${payment.bank_reference}.` : "",
        "This document does not record a new payment.",
      ].filter(Boolean).join("\n\n");
    }
  }
  const pdf = await renderOfficePdf({
    layout,
    title: document.title,
    reference: document.reference,
    issueDate: document.issue_date,
    draft: version.status === "draft",
    letterhead,
    letter: layout === "letter" ? {
      recipientName: body.recipientName ?? "",
      recipientAddress: body.recipientAddress ?? "",
      subject: body.subject ?? "",
      bodyText: body.bodyText ?? "",
      signatoryName: body.signatoryName ?? "",
      signatoryTitle: body.signatoryTitle ?? "",
      closing: body.closing ?? "Yours sincerely,",
    } : undefined,
    proforma,
    bodyText,
    terms: template?.terms,
    closing: template?.closing,
    signatoryName: template?.signatory_name,
    signatoryTitle: template?.signatory_title,
  });
  return pdfResponse(pdf, document.reference ?? "draft");
}

function pdfResponse(pdf: Buffer, name: string) {
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name.replace(/[^A-Za-z0-9._-]+/g, "_")}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
