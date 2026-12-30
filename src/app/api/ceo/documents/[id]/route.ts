import { getStaff } from "@/lib/auth";
import { BUSINESS_DOCUMENT_BUCKET, previewKind } from "@/lib/documents/files";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff || staff.role !== "ceo" || staff.status !== "active") return new Response("Not allowed", { status: 403 });
  const { id } = await params;
  const supabase = await createClient();
  const { data: document } = await supabase.from("documents").select("id, title, reference, current_version_id").eq("id", id).maybeSingle();
  if (!document?.current_version_id) return new Response("Not found", { status: 404 });
  const { data: version } = await supabase.from("document_versions").select("id, storage_path, mime_type").eq("id", document.current_version_id).maybeSingle();
  if (!version?.storage_path || !version.mime_type) return new Response("This document has no stored file yet.", { status: 404 });
  const { data, error } = await createAdminClient().storage.from(BUSINESS_DOCUMENT_BUCKET).download(version.storage_path);
  if (error || !data) return new Response("The file could not be read", { status: 500 });
  const download = new URL(request.url).searchParams.get("download") === "1";
  await supabase.from("document_activity").insert({
    actor_id: staff.id,
    action: download ? "downloaded" : "opened",
    document_id: document.id,
    version_id: version.id,
    detail: {},
  });
  const disposition = download || previewKind(version.mime_type) === "download" ? "attachment" : "inline";
  const filename = `${(document.reference ?? document.title).replace(/[^A-Za-z0-9._-]+/g, "_")}`;
  return new Response(data, {
    headers: {
      "Content-Type": version.mime_type,
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
