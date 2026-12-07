import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const makeId = params.get("make") ?? "";
  const search = params.get("q") ?? "";
  const rawPage = params.get("page") ?? "0";
  if (!uuid.test(makeId) || search.length > 120 || !/^\d{1,3}$/.test(rawPage) || Number(rawPage) > 200) {
    return Response.json({ error: "Invalid model search." }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_active_vehicle_models", {
    p_make_id: makeId, p_search: search, p_offset: Number(rawPage) * 50,
  });
  if (error) {
    console.error("Could not search vehicle models:", error.message);
    return Response.json({ error: "Could not load models. Please try again." }, { status: 503 });
  }
  return Response.json({ items: data.slice(0, 50), hasMore: data.length > 50 });
}
