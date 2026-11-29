import { describe, expect, it } from "vitest";
import { TEST } from "../helpers/fixtures";
import { anonClient, serviceClient, signInAal2 } from "../helpers/supabase";

const stamp = () => Date.now().toString(36);
const uniqueVin = () => `ZFF67NFA2E${String(Math.floor(1000000 + Math.random() * 8999999))}`;

async function publishAvailableVehicle() {
  const admin = await signInAal2(TEST.admin.email, TEST.admin.password, TEST.admin.totp);
  const ceo = await signInAal2(TEST.ceo.email, TEST.ceo.password, TEST.ceo.totp);
  const created = await admin
    .from("vehicles")
    .insert({
      vin: uniqueVin(),
      year: 2019,
      make: "OrderMake",
      model: "OrderModel",
      price_cents: 40_000_00,
      mileage: 8000,
      location: "Miami, FL",
      title_status: "clean",
      is_mock: false,
    })
    .select("id")
    .single();
  expect(created.error).toBeNull();
  expect((await admin.from("vehicles").update({ status: "submitted" }).eq("id", created.data!.id)).error).toBeNull();
  expect((await ceo.rpc("approve_vehicle", { p_id: created.data!.id })).error).toBeNull();
  expect((await admin.from("vehicles").update({ status: "available" }).eq("id", created.data!.id)).error).toBeNull();
  return created.data!.id as string;
}

async function ensureDestination(ceo: Awaited<ReturnType<typeof signInAal2>>, country: string, port: string) {
  const existing = await ceo.from("destinations").select("*").eq("country", country).eq("port", port).maybeSingle();
  if (existing.data) return existing.data.id as string;
  const created = await ceo.from("destinations").insert({ country, port, status: "open", notes: "MOCK DATA" }).select("id").single();
  expect(created.error).toBeNull();
  return created.data!.id;
}

async function openEnquiry(vehicleId: string, destinationId: string, email: string) {
  const admin = serviceClient();
  const { data, error } = await admin.rpc("submit_enquiry", {
    p_kind: "quote_request",
    p_name: "Order Buyer",
    p_email: email,
    p_whatsapp: null,
    p_preferred: "email",
    p_vehicle_id: vehicleId,
    p_destination_id: destinationId,
    p_destination_other: null,
    p_message: "MOCK DATA order test",
    p_source_path: "/inventory/test",
    p_rate_key: `order:${stamp()}`,
  });
  expect(error).toBeNull();
  const row = Array.isArray(data) ? data[0] : data;
  return row as { enquiry_id: string; reference: string };
}

async function sentQuote(ceo: Awaited<ReturnType<typeof signInAal2>>, vehicleId: string) {
  const destinationId = await ensureDestination(ceo, "Ghana", `Tema-O-${stamp()}`);
  const enquiry = await openEnquiry(vehicleId, destinationId, `order.${stamp()}@example.com`);
  const created = await ceo.rpc("create_quote", { p_enquiry_id: enquiry.enquiry_id, p_destination_id: destinationId });
  expect(created.error).toBeNull();
  const quoteId = created.data!.id as string;
  expect((await ceo.from("quotes").update({ shipping_method: "container" }).eq("id", quoteId)).error).toBeNull();
  expect((await ceo.rpc("preview_quote", { p_id: quoteId })).error).toBeNull();
  expect((await ceo.rpc("send_quote", { p_id: quoteId })).error).toBeNull();
  return quoteId;
}

async function fillWire(ceo: Awaited<ReturnType<typeof signInAal2>>) {
  const updated = await ceo
    .from("site_settings")
    .update({
      bank_name: "MOCK DATA Bank",
      account_name: "Raptors Auto Group",
      account_number: "12345678",
      routing: "111000025",
      swift: "MOCKUS33",
    })
    .eq("singleton", true);
  expect(updated.error).toBeNull();
}

describe("orders payments invoices and receipts", () => {
  it("Administrator cannot read orders, invoices, payments or receipts", async () => {
    const db = await signInAal2(TEST.admin.email, TEST.admin.password, TEST.admin.totp);
    for (const table of ["orders", "invoices", "invoice_lines", "payments", "receipts"] as const) {
      const { data } = await db.from(table).select("id");
      expect(data ?? [], table).toEqual([]);
    }
    const { data: money } = await db.from("approval_requests").select("id, type").in("type", ["refund", "write_off", "status_override"]);
    expect(money ?? []).toEqual([]);
  });

  it("anonymous visitors cannot read money tables", async () => {
    const db = anonClient();
    for (const table of ["orders", "invoices", "payments", "receipts"] as const) {
      const { data, error } = await db.from(table).select("id");
      expect(data ?? [], table).toEqual([]);
      expect(error, table).toBeTruthy();
    }
  });

  it("cannot insert a payment without the bank tick, and payments cannot be updated or deleted", async () => {
    const svc = serviceClient();
    const bad = await svc.from("payments").insert({
      order_id: "00000000-0000-0000-0000-000000000001",
      invoice_id: "00000000-0000-0000-0000-000000000001",
      kind: "deposit",
      amount_cents: 100,
      received_on: "2026-11-22",
      bank_reference: "x",
      funds_cleared_in_bank: false,
      recorded_by: TEST.ceo.id,
    });
    expect(bad.error).toBeTruthy();

    const ceo = await signInAal2(TEST.ceo.email, TEST.ceo.password, TEST.ceo.totp);
    const write = await ceo.from("payments").insert({
      order_id: "00000000-0000-0000-0000-000000000001",
      invoice_id: "00000000-0000-0000-0000-000000000001",
      kind: "deposit",
      amount_cents: 100,
      received_on: "2026-11-22",
      bank_reference: "x",
      funds_cleared_in_bank: true,
      recorded_by: TEST.ceo.id,
    });
    expect(write.error).toBeTruthy();
  });

  it("accept quote → send invoice → record deposit with tick → reserved, then paid in full → sold", async () => {
    const ceo = await signInAal2(TEST.ceo.email, TEST.ceo.password, TEST.ceo.totp);
    const finance = await signInAal2(TEST.finance.email, TEST.finance.password, TEST.finance.totp);
    const vehicleId = await publishAvailableVehicle();
    const quoteId = await sentQuote(ceo, vehicleId);
    const today = new Date().toISOString().slice(0, 10);

    const accepted = await ceo.rpc("record_quote_acceptance", {
      p_id: quoteId,
      p_method: "email",
      p_accepted_on: today,
      p_note: "MOCK DATA accepted",
    });
    expect(accepted.error).toBeNull();

    const order = await ceo.from("orders").select("*").eq("quote_id", quoteId).single();
    expect(order.error).toBeNull();
    expect(order.data?.reference).toMatch(/^O-\d{4}-\d{4}$/);
    expect(order.data?.status).toBe("awaiting_deposit");
    const orderId = order.data!.id;
    const total = order.data!.total_cents as number;

    const invoice = await ceo.from("invoices").select("*").eq("order_id", orderId).single();
    expect(invoice.error).toBeNull();
    expect(invoice.data?.status).toBe("draft");
    const invoiceId = invoice.data!.id;

    const payTooSoon = await ceo.rpc("record_payment", {
      p_order_id: orderId,
      p_amount_cents: 10_000_00,
      p_received_on: today,
      p_kind: "deposit",
      p_bank_reference: "WIRE-1",
      p_funds_cleared_in_bank: true,
    });
    expect(payTooSoon.error?.message).toMatch(/send the invoice/i);

    const noTick = await ceo.rpc("record_payment", {
      p_order_id: orderId,
      p_amount_cents: 10_000_00,
      p_received_on: today,
      p_kind: "deposit",
      p_bank_reference: "WIRE-1",
      p_funds_cleared_in_bank: false,
    });
    expect(noTick.error?.message).toMatch(/bank account/i);

    await fillWire(ceo);
    expect((await ceo.rpc("save_invoice", { p_id: invoiceId, p_deposit_cents: 10_000_00, p_deposit_due: today, p_notes: null })).error).toBeNull();
    expect((await ceo.rpc("preview_invoice", { p_id: invoiceId })).error).toBeNull();
    const sent = await ceo.rpc("send_invoice", { p_id: invoiceId });
    expect(sent.error).toBeNull();
    expect(sent.data?.number).toMatch(/^INV-\d{4}-\d{4}$/);
    expect(sent.data?.payment_ref).toMatch(/^RAG-\d{4}-\d{4}$/);

    const tamper = await ceo.from("invoices").update({ notes: "tamper" }).eq("id", invoiceId);
    expect(tamper.error).toBeTruthy();

    const reservedDirect = await ceo.from("vehicles").update({ status: "reserved" }).eq("id", vehicleId);
    expect(reservedDirect.error).toBeTruthy();

    const deposit = await finance.rpc("record_payment", {
      p_order_id: orderId,
      p_amount_cents: 10_000_00,
      p_received_on: today,
      p_kind: "deposit",
      p_bank_reference: `WIRE-${stamp()}`,
      p_funds_cleared_in_bank: true,
    });
    expect(deposit.error).toBeNull();
    expect(deposit.data?.number).toMatch(/^REC-\d{4}-\d{4}$/);
    expect(deposit.data?.paid_to_date_cents).toBe(10_000_00);
    expect(deposit.data?.paid_in_full).toBe(false);

    const afterDeposit = await ceo.from("orders").select("status, paid_cents").eq("id", orderId).single();
    expect(afterDeposit.data?.status).toBe("deposit_received");
    const vehicleAfterDeposit = await ceo.from("vehicles").select("status").eq("id", vehicleId).single();
    expect(vehicleAfterDeposit.data?.status).toBe("reserved");
    const reservations = await ceo.from("reservations").select("*").eq("vehicle_id", vehicleId).eq("status", "active");
    expect(reservations.data).toHaveLength(1);

    const over = await finance.rpc("record_payment", {
      p_order_id: orderId,
      p_amount_cents: total,
      p_received_on: today,
      p_kind: "balance",
      p_bank_reference: "TOO-MUCH",
      p_funds_cleared_in_bank: true,
    });
    expect(over.error?.message).toMatch(/balance/i);

    const balance = await finance.rpc("record_payment", {
      p_order_id: orderId,
      p_amount_cents: total - 10_000_00,
      p_received_on: today,
      p_kind: "balance",
      p_bank_reference: `WIRE-${stamp()}`,
      p_funds_cleared_in_bank: true,
    });
    expect(balance.error).toBeNull();
    expect(balance.data?.paid_in_full).toBe(true);

    const sold = await ceo.from("vehicles").select("status").eq("id", vehicleId).single();
    expect(sold.data?.status).toBe("sold");
    const paid = await ceo.from("orders").select("status, paid_cents, balance_cents").eq("id", orderId).single();
    expect(paid.data?.status).toBe("paid_in_full");
    expect(paid.data?.paid_cents).toBe(total);
    expect(paid.data?.balance_cents).toBe(0);

    const payUpdate = await ceo.from("payments").update({ bank_reference: "no" }).eq("order_id", orderId);
    expect(payUpdate.error).toBeTruthy();
    const payDelete = await ceo.from("payments").delete().eq("order_id", orderId);
    expect(payDelete.error).toBeTruthy();
    const recUpdate = await ceo.from("receipts").update({ issued_to: "no" }).eq("order_id", orderId);
    expect(recUpdate.error).toBeTruthy();
  });

  it("blocks booking shipping until paid in full unless the CEO records an override; Finance cannot approve a refund", async () => {
    const ceo = await signInAal2(TEST.ceo.email, TEST.ceo.password, TEST.ceo.totp);
    const finance = await signInAal2(TEST.finance.email, TEST.finance.password, TEST.finance.totp);
    const admin = await signInAal2(TEST.admin.email, TEST.admin.password, TEST.admin.totp);
    const vehicleId = await publishAvailableVehicle();
    const quoteId = await sentQuote(ceo, vehicleId);
    const today = new Date().toISOString().slice(0, 10);
    expect((await ceo.rpc("record_quote_acceptance", { p_id: quoteId, p_method: "email", p_accepted_on: today, p_note: null })).error).toBeNull();
    const order = await ceo.from("orders").select("id").eq("quote_id", quoteId).single();
    const orderId = order.data!.id;

    const shipment = await admin.from("shipments").insert({ vehicle_id: vehicleId }).select("id, order_id").single();
    expect(shipment.error).toBeNull();
    expect(shipment.data?.order_id).toBe(orderId);

    const booked = await admin.from("shipments").update({ booking_reference: "BK-1" }).eq("id", shipment.data!.id);
    expect(booked.error?.message).toMatch(/paid in full|override/i);

    const funds = await admin.from("shipment_checklist_items").update({ done: true }).eq("shipment_id", shipment.data!.id).eq("item_key", "funds_cleared");
    expect(funds.error?.message).toMatch(/paid in full|override/i);

    const refund = await finance.rpc("request_money_approval", {
      p_type: "refund",
      p_order_id: orderId,
      p_summary: "MOCK DATA refund request",
      p_payload: { amount_cents: 100 },
    });
    expect(refund.error).toBeNull();
    const financeApprove = await finance.rpc("approve_money_approval", { p_id: refund.data!.id });
    expect(financeApprove.error?.message).toMatch(/CEO/i);

    const override = await ceo.rpc("record_order_override", {
      p_order_id: orderId,
      p_step: "book_shipping",
      p_reason: "Customer sails this week",
    });
    expect(override.error).toBeNull();
    const bookedAfter = await admin.from("shipments").update({ booking_reference: "BK-2" }).eq("id", shipment.data!.id);
    expect(bookedAfter.error).toBeNull();
  });
});
