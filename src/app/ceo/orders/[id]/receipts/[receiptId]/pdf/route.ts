import { getStaff } from "@/lib/auth";
import { loadReceiptDocument } from "@/lib/order-document";
import { ISSUED_BUCKET } from "@/lib/quote-document";
import { renderReceiptPdf } from "@/lib/pdf/ReceiptPdf";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; receiptId: string }> }) {
  const staff = await getStaff();
  if (!staff || staff.status !== "active" || !["ceo", "sales", "finance"].includes(staff.role)) {
    return new Response("Not allowed", { status: 403 });
  }
  const { receiptId } = await params;
  const supabase = await createClient();
  const doc = await loadReceiptDocument(supabase, receiptId);
  if (!doc) return new Response("Not found", { status: 404 });

  let pdf: Buffer;
  if (doc.receipt.pdf_path) {
    const { data, error } = await createAdminClient().storage.from(ISSUED_BUCKET).download(doc.receipt.pdf_path);
    if (error || !data) return new Response("The stored PDF could not be read", { status: 500 });
    pdf = Buffer.from(await data.arrayBuffer());
  } else {
    pdf = await renderReceiptPdf(doc);
  }
  const name = doc.receipt.number ?? "REC";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${name}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
