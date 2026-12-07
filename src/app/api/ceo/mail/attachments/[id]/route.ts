import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth";
import { safeMailFilename } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff || staff.status !== "active" || staff.role !== "ceo") {
    return new NextResponse("Not allowed", { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Not found", { status: 404 });
  const admin = createAdminClient();
  const { data: file, error } = await admin.from("mail_attachments").select("storage_path,filename,mime_type")
    .eq("id", id).maybeSingle();
  if (error) return new NextResponse("Could not load attachment", { status: 500 });
  if (!file) return new NextResponse("Not found", { status: 404 });
  const { data, error: downloadError } = await admin.storage.from("mail-attachments").download(file.storage_path);
  if (downloadError || !data) return new NextResponse("Attachment unavailable", { status: 404 });
  const filename = safeMailFilename(file.filename);
  return new NextResponse(new Uint8Array(await data.arrayBuffer()), {
    headers: {
      "Content-Type": file.mime_type,
      "Content-Disposition": `inline; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
