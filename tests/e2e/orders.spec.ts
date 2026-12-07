import { expect, test, type Page } from "@playwright/test";
import { TEST } from "../helpers/fixtures";
import { mailpitMessages, waitForMail } from "../helpers/mailpit";
import { anonClient, serviceClient, totpFresh } from "../helpers/supabase";

async function apiSignIn(email: string, password: string, secret: string) {
  const supabase = anonClient();
  const signed = await supabase.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw new Error(signed.error?.message ?? "sign-in failed");
  const factors = await supabase.auth.mfa.listFactors();
  const factorId = factors.data?.totp[0]?.id;
  if (!factorId) throw new Error("no two-step factor");
  const challenge = await supabase.auth.mfa.challenge({ factorId });
  if (challenge.error || !challenge.data) throw new Error(challenge.error?.message ?? "challenge failed");
  const verified = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.data.id, code: await totpFresh(secret) });
  if (verified.error) throw new Error(verified.error.message);
  return supabase;
}

async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(TEST.ceo.email);
  await page.getByLabel("Password").fill(TEST.ceo.password);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/two-step/);
  await page.getByLabel("6-digit code").fill(await totpFresh(TEST.ceo.totp));
  await page.getByRole("button", { name: "Verify" }).click();
  await page.waitForURL((url) => !url.pathname.includes("two-step"));
}

async function approveTemplate(supabase: Awaited<ReturnType<typeof apiSignIn>>, key: string) {
  const latest = await supabase.from("email_templates").select("id,status").eq("key", key).order("version", { ascending: false }).limit(1).maybeSingle();
  expect(latest.error).toBeNull();
  expect(latest.data).not.toBeNull();
  if (latest.data!.status !== "approved") {
    expect((await supabase.from("email_templates").update({ status: "approved" }).eq("id", latest.data!.id)).error).toBeNull();
  }
}

test("order confirmation, invoice, and payment receipt emails preview and send without changing payment rules", async ({ page }) => {
  test.setTimeout(300_000);
  const stamp = Date.now();
  const email = `orders.${stamp}@example.com`;
  const admin = await apiSignIn(TEST.admin.email, TEST.admin.password, TEST.admin.totp);
  const ceo = await apiSignIn(TEST.ceo.email, TEST.ceo.password, TEST.ceo.totp);
  for (const key of ["invoice_sent", "order_confirmation", "payment_received", "paid_in_full"]) await approveTemplate(ceo, key);

  const vehicle = await admin.from("vehicles").insert({
    vin: `ZFF67NFA2G${String(Math.floor(1000000 + Math.random() * 8999999))}`,
    year: 2020,
    make: `OrderE2E${stamp}`,
    model: "Touring",
    price_cents: 82_000_00,
    mileage: 8_100,
    location: "Miami, FL",
    title_status: "clean",
    description: "MOCK DATA vehicle for the order email browser check.",
    features: ["Touring package"],
    status: "available",
  }).select("id").single();
  expect(vehicle.error).toBeNull();

  const destination = await ceo.from("destinations").insert({
    country: "Ghana",
    port: `Tema-${stamp}`,
    status: "open",
    notes: "MOCK DATA e2e",
  }).select("id").single();
  expect(destination.error).toBeNull();
  const enquiryResult = await serviceClient().rpc("submit_enquiry", {
    p_kind: "quote_request",
    p_name: `Order Buyer ${stamp}`,
    p_email: email,
    p_whatsapp: null,
    p_preferred: "email",
    p_vehicle_id: vehicle.data!.id,
    p_destination_id: destination.data!.id,
    p_destination_other: null,
    p_message: "MOCK DATA order communication check",
    p_source_path: "/inventory/order-e2e",
    p_rate_key: `order-e2e:${stamp}`,
  });
  expect(enquiryResult.error).toBeNull();
  const enquiry = Array.isArray(enquiryResult.data) ? enquiryResult.data[0] : enquiryResult.data;
  const quote = await ceo.rpc("create_quote", { p_enquiry_id: enquiry.enquiry_id, p_destination_id: destination.data!.id });
  expect(quote.error).toBeNull();
  expect((await ceo.from("quotes").update({ shipping_method: "container" }).eq("id", quote.data!.id)).error).toBeNull();
  expect((await ceo.rpc("preview_quote", { p_id: quote.data!.id })).error).toBeNull();
  expect((await ceo.rpc("send_quote", { p_id: quote.data!.id })).error).toBeNull();
  expect((await ceo.rpc("record_quote_acceptance", {
    p_id: quote.data!.id,
    p_method: "email",
    p_accepted_on: new Date().toISOString().slice(0, 10),
    p_note: "MOCK DATA accepted for customer email test",
  })).error).toBeNull();

  const order = await ceo.from("orders").select("id,reference,deposit_cents,status").eq("quote_id", quote.data!.id).single();
  expect(order.error).toBeNull();
  expect(order.data).toMatchObject({ status: "awaiting_deposit" });
  const invoice = await ceo.from("invoices").select("id,status").eq("order_id", order.data!.id).single();
  expect(invoice.data?.status).toBe("draft");
  const settings = await ceo.from("site_settings").update({
    bank_name: "MOCK DATA Bank",
    account_name: "Raptors Auto Group",
    account_number: "12345678",
    routing: "111000025",
    swift: "MOCKUS33",
  }).eq("singleton", true);
  expect(settings.error).toBeNull();

  await signIn(page);
  await page.goto(`/ceo/orders/${order.data!.id}`);
  const orderPreview = page.frameLocator('iframe[title="Order confirmation email preview"]');
  await expect(orderPreview.locator('img[alt="Raptors Auto Group"]')).toBeVisible();
  await expect(orderPreview.locator("body")).toContainText(order.data!.reference!);
  const initialMessages = (await mailpitMessages()).messages.filter((message) => message.To.some((to) => to.Address === email));

  await page.getByRole("button", { name: "Send order confirmation" }).click();
  await expect(page.getByText("Order confirmation email sent.", { exact: true })).toBeVisible({ timeout: 30_000 });
  await waitForMail((message) => message.To.some((to) => to.Address === email) && /order/i.test(message.Subject));
  const orderCommunication = await ceo.from("customer_communications")
    .select("id,status,to_email,idempotency_key")
    .eq("order_id", order.data!.id)
    .eq("kind", "order");
  expect(orderCommunication.data).toHaveLength(1);
  expect(orderCommunication.data?.[0]).toMatchObject({
    status: "sent",
    to_email: email,
    idempotency_key: `template:order_confirmation:${order.data!.id}`,
  });

  await page.getByLabel("Deposit (USD)").fill("5000");
  await page.getByRole("button", { name: "Save invoice" }).click();
  await expect(page.getByText("Saved. Nothing has been sent.", { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const invoicePreview = page.frameLocator('iframe[title="Invoice email preview"]');
  await expect(invoicePreview.locator('img[alt="Raptors Auto Group"]')).toBeVisible({ timeout: 45_000 });
  await expect(invoicePreview.locator("body")).toContainText("Payment instructions");
  await page.getByRole("button", { name: "Send invoice" }).click();
  await page.getByRole("alertdialog", { name: "Confirm sending invoice" }).getByRole("button", { name: "Confirm and send" }).click();
  await expect(page.getByText(/Invoice INV-\d{4}-\d{4} sent to/)).toBeVisible({ timeout: 60_000 });
  await waitForMail((message) => message.To.some((to) => to.Address === email) && /invoice/i.test(message.Subject));
  const sentInvoice = await ceo.from("invoices").select("status").eq("id", invoice.data!.id).single();
  expect(sentInvoice.data?.status).toBe("sent");
  const invoiceCommunication = await ceo.from("customer_communications")
    .select("status,to_email,idempotency_key")
    .eq("order_id", order.data!.id)
    .eq("kind", "invoice");
  expect(invoiceCommunication.data).toHaveLength(1);
  expect(invoiceCommunication.data?.[0]).toMatchObject({
    status: "sent",
    to_email: email,
    idempotency_key: `template:invoice_sent:${invoice.data!.id}`,
  });

  await page.getByLabel("Amount received (USD)").fill("5000");
  await page.getByLabel("Bank reference").fill(`BANK-${stamp}`);
  await page.getByLabel("I have seen this money arrive in the Raptors bank account.").check();
  await page.getByRole("button", { name: "Confirm and record payment" }).click();
  await expect(page.getByRole("status").getByText("Payment recorded. Review the receipt email preview before sending.")).toBeVisible({ timeout: 30_000 });

  await page.setViewportSize({ width: 390, height: 844 });
  const receiptPreview = page.frameLocator('iframe[title^="Receipt email preview"]');
  await expect(receiptPreview.locator('img[alt="Raptors Auto Group"]')).toBeVisible({ timeout: 30_000 });
  const mobileWidths = await receiptPreview.locator("body").evaluate((body) => ({
    clientWidth: body.ownerDocument.documentElement.clientWidth,
    scrollWidth: body.ownerDocument.documentElement.scrollWidth,
  }));
  expect(mobileWidths.scrollWidth).toBeLessThanOrEqual(mobileWidths.clientWidth + 1);
  const beforeReceiptSend = (await mailpitMessages()).messages.filter((message) => message.To.some((to) => to.Address === email));
  expect(beforeReceiptSend).toHaveLength(initialMessages.length + 2);

  await page.getByRole("button", { name: "Send receipt email" }).click();
  await expect(page.getByText("Receipt email sent.", { exact: true })).toBeVisible({ timeout: 60_000 });
  await waitForMail((message) => message.To.some((to) => to.Address === email) && /receipt|payment/i.test(message.Subject));
  const receipt = await ceo.from("receipts").select("id,paid_in_full").eq("order_id", order.data!.id).single();
  expect(receipt.data?.paid_in_full).toBe(false);
  const receiptCommunication = await ceo.from("customer_communications")
    .select("status,to_email,idempotency_key")
    .eq("order_id", order.data!.id)
    .eq("kind", "payment");
  expect(receiptCommunication.data).toHaveLength(1);
  expect(receiptCommunication.data?.[0]).toMatchObject({
    status: "sent",
    to_email: email,
    idempotency_key: `template:payment_received:${receipt.data!.id}`,
  });
  const finalOrder = await ceo.from("orders").select("status,paid_cents").eq("id", order.data!.id).single();
  expect(finalOrder.data?.status).toBe("deposit_received");
  expect(finalOrder.data?.paid_cents).toBe(order.data!.deposit_cents);
  expect((await mailpitMessages()).messages.filter((message) => message.To.some((to) => to.Address === email))).toHaveLength(initialMessages.length + 3);
});
