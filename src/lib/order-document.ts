import { loadVehicleCoverBuffer } from "@/lib/media/cover";
import { quoteTotals } from "@/lib/quotes";
import { ISSUED_BUCKET } from "@/lib/quote-document";
import type { createClient } from "@/lib/supabase/server";
import type {
  Customer,
  Destination,
  Invoice,
  InvoiceLine,
  InvoiceLocalCharge,
  Order,
  Payment,
  Receipt,
  SiteSettings,
  Vehicle,
} from "@/lib/db/types";

export { ISSUED_BUCKET };

type Client = Awaited<ReturnType<typeof createClient>>;

export function issuedInvoicePath(invoiceId: string, number: string) {
  return `invoices/${invoiceId}/${number}.pdf`;
}

export function issuedReceiptPath(receiptId: string, number: string) {
  return `receipts/${receiptId}/${number}.pdf`;
}

export type WireSettings = Pick<
  SiteSettings,
  "legal_name" | "licence" | "city" | "bank_name" | "account_name" | "account_number" | "routing" | "swift" | "bank_address" | "wire_notes" | "zelle_email" | "business_address" | "correspondence_address"
>;

export type InvoiceDocument = {
  order: Order;
  invoice: Invoice;
  lines: InvoiceLine[];
  local: InvoiceLocalCharge[];
  customer: Customer;
  vehicle: Vehicle;
  destination: Destination | null;
  settings: WireSettings;
  totals: { subtotalCents: number; discountCents: number; totalCents: number; localEstimateCents: number };
  vehicleImage?: Buffer | null;
};

export type ReceiptDocument = {
  order: Order;
  invoice: Invoice | null;
  receipt: Receipt;
  payment: Payment | null;
  customer: Customer;
  vehicle: Vehicle;
  settings: WireSettings;
  vehicleImage?: Buffer | null;
};

export async function loadInvoiceDocument(supabase: Client, invoiceId: string): Promise<InvoiceDocument | null> {
  const { data: invoice } = await supabase.from("invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (!invoice) return null;
  const { data: order } = await supabase.from("orders").select("*").eq("id", invoice.order_id).maybeSingle();
  if (!order) return null;
  const [{ data: lines }, { data: local }, { data: customer }, { data: vehicle }, { data: destination }, { data: settings }] = await Promise.all([
    supabase.from("invoice_lines").select("*").eq("invoice_id", invoiceId).order("position").order("kind"),
    supabase.from("invoice_local_charges").select("*").eq("invoice_id", invoiceId).order("position"),
    supabase.from("customers").select("*").eq("id", order.customer_id).maybeSingle(),
    supabase.from("vehicles").select("*").eq("id", order.vehicle_id).maybeSingle(),
    order.destination_id ? supabase.from("destinations").select("*").eq("id", order.destination_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("site_settings").select("*").eq("singleton", true).maybeSingle(),
  ]);
  if (!customer || !vehicle) return null;
  const vehicleImage = await loadVehicleCoverBuffer(vehicle.id);
  return {
    order,
    invoice,
    lines: lines ?? [],
    local: local ?? [],
    customer,
    vehicle,
    destination: destination ?? null,
    settings: {
      legal_name: settings?.legal_name ?? null,
      licence: settings?.licence ?? null,
      city: settings?.city ?? null,
      bank_name: settings?.bank_name ?? null,
      account_name: settings?.account_name ?? null,
      account_number: settings?.account_number ?? null,
      routing: settings?.routing ?? null,
      swift: settings?.swift ?? null,
      bank_address: settings?.bank_address ?? null,
      wire_notes: settings?.wire_notes ?? null,
      zelle_email: settings?.zelle_email ?? null,
      business_address: settings?.business_address ?? null,
      correspondence_address: settings?.correspondence_address ?? null,
    },
    totals: quoteTotals(lines ?? [], local ?? []),
    vehicleImage,
  };
}

export async function loadReceiptDocument(supabase: Client, receiptId: string): Promise<ReceiptDocument | null> {
  const { data: receipt } = await supabase.from("receipts").select("*").eq("id", receiptId).maybeSingle();
  if (!receipt) return null;
  const { data: order } = await supabase.from("orders").select("*").eq("id", receipt.order_id).maybeSingle();
  if (!order) return null;
  const [{ data: invoice }, { data: customer }, { data: vehicle }, { data: payment }, { data: settings }] = await Promise.all([
    supabase.from("invoices").select("*").eq("order_id", order.id).eq("status", "sent").order("sent_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("customers").select("*").eq("id", order.customer_id).maybeSingle(),
    supabase.from("vehicles").select("*").eq("id", order.vehicle_id).maybeSingle(),
    supabase.from("payments").select("*").eq("id", receipt.payment_id).maybeSingle(),
    supabase.from("site_settings").select("*").eq("singleton", true).maybeSingle(),
  ]);
  if (!customer || !vehicle) return null;
  const vehicleImage = await loadVehicleCoverBuffer(vehicle.id);
  return {
    order,
    invoice: invoice ?? null,
    receipt,
    payment: payment ?? null,
    customer,
    vehicle,
    settings: {
      legal_name: settings?.legal_name ?? null,
      licence: settings?.licence ?? null,
      city: settings?.city ?? null,
      bank_name: settings?.bank_name ?? null,
      account_name: settings?.account_name ?? null,
      account_number: settings?.account_number ?? null,
      routing: settings?.routing ?? null,
      swift: settings?.swift ?? null,
      bank_address: settings?.bank_address ?? null,
      wire_notes: settings?.wire_notes ?? null,      zelle_email: settings?.zelle_email ?? null,
      business_address: settings?.business_address ?? null,
      correspondence_address: settings?.correspondence_address ?? null,    },
    vehicleImage,
  };
}
