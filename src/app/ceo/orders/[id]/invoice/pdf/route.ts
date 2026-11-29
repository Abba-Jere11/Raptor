import { getStaff } from "@/lib/auth";
import { loadInvoiceDocument } from "@/lib/order-document";
import { ISSUED_BUCKET } from "@/lib/quote-document";
import { renderInvoicePdf } from "@/lib/pdf/InvoicePdf";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff || staff.status !== "active" || !["ceo", "sales", "finance"].includes(staff.role)) {
    return new Response("Not allowed", { status: 403 });
  }
  const { id } = await params;
  const supabase = await createClient();
  const { data: invoice } = await supabase.from("invoices").select("id").eq("order_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!invoice) return new Response("Not found", { status: 404 });
  const doc = await loadInvoiceDocument(supabase, invoice.id);
  if (!doc) return new Response("Not found", { status: 404 });

  let pdf: Buffer;
  const draft = doc.invoice.status === "draft" || doc.invoice.status === "previewed";
  if (!draft && doc.invoice.pdf_path) {
    const { data, error } = await createAdminClient().storage.from(ISSUED_BUCKET).download(doc.invoice.pdf_path);
    if (error || !data) return new Response("The stored PDF could not be read", { status: 500 });
    pdf = Buffer.from(await data.arrayBuffer());
  } else {
    pdf = await renderInvoicePdf(doc, { draft });
  }
  const name = doc.invoice.number ?? `INV-DRAFT-${doc.invoice.revision}`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
