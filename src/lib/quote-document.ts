import { loadVehicleCoverBuffer } from "@/lib/media/cover";
import type { QuoteDocument } from "@/lib/quotes";
import { quoteLineAmounts, quoteTotals } from "@/lib/quotes";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export const ISSUED_BUCKET = "issued-documents";

export function issuedPdfPath(quoteId: string, number: string) {
  return `quotes/${quoteId}/${number}.pdf`;
}

/** Everything the quotation PDF and email need, read with the signed-in user's permissions. */
export async function loadQuoteDocument(supabase: Client, id: string): Promise<QuoteDocument | null> {
  const { data: quote } = await supabase.from("quotes").select("*").eq("id", id).maybeSingle();
  if (!quote) return null;
  const [{ data: lines }, { data: local }, { data: customer }, { data: vehicle }, { data: destination }, { data: settings }] = await Promise.all([
    supabase.from("quote_lines").select("*").eq("quote_id", id).order("position").order("kind"),
    supabase.from("quote_local_charges").select("*").eq("quote_id", id).order("position"),
    supabase.from("customers").select("*").eq("id", quote.customer_id).maybeSingle(),
    supabase.from("vehicles").select("*").eq("id", quote.vehicle_id).maybeSingle(),
    quote.destination_id ? supabase.from("destinations").select("*").eq("id", quote.destination_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("public_site_settings").select("legal_name, licence, city").maybeSingle(),
  ]);
  if (!customer || !vehicle) return null;
  const currentLines = (lines ?? []).map((line) => {
    if (line.kind !== "vehicle" || !["draft", "previewed"].includes(quote.status)) return line;
    return { ...line, amount_cents: vehicle.price_cents, quantity: 1, unit_price_cents: vehicle.price_cents };
  });
  const calculatedAmounts = quoteLineAmounts(currentLines);
  const calculatedLines = currentLines.map((line, index) => ({ ...line, amount_cents: calculatedAmounts[index] }));
  const vehicleImage = await loadVehicleCoverBuffer(vehicle.id);
  return {
    quote,
    lines: calculatedLines,
    local: local ?? [],
    customer,
    vehicle,
    destination: destination ?? null,
    settings: { legal_name: settings?.legal_name ?? null, licence: settings?.licence ?? null, city: settings?.city ?? null },
    totals: quoteTotals(calculatedLines, local ?? []),
    vehicleImage,
  };
}
