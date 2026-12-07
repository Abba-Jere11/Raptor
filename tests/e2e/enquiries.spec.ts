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

test("general and vehicle enquiries are acknowledged, managed, and replied to once", async ({ page }) => {
  test.setTimeout(300_000);
  const stamp = Date.now();
  const generalName = `M8 General ${stamp}`;
  const generalEmail = `general.${stamp}@example.com`;
  const generalSubject = `M8 general question ${stamp}`;
  const generalMessage = "Please tell me about your export process.";
  const vehicleName = `M8 Vehicle ${stamp}`;
  const vehicleEmail = `vehicle.${stamp}@example.com`;

  const admin = await apiSignIn(TEST.admin.email, TEST.admin.password, TEST.admin.totp);
  const ceo = await apiSignIn(TEST.ceo.email, TEST.ceo.password, TEST.ceo.totp);
  for (const key of ["enquiry_received", "information_request", "staff_new_enquiry"]) {
    await approveTemplate(ceo, key);
  }

  const vehicle = await admin.from("vehicles").insert({
    vin: `ZFF67NFA2F${String(Math.floor(1000000 + Math.random() * 8999999))}`,
    year: 2019,
    make: `InboxE2E${stamp}`,
    model: "Coupe",
    price_cents: 74_500_00,
    mileage: 12_400,
    location: "Miami, FL",
    title_status: "clean",
    description: "MOCK DATA vehicle for the enquiry browser check.",
    features: ["Leather interior"],
    status: "available",
  }).select("id, slug").single();
  expect(vehicle.error).toBeNull();

  await page.goto("/contact");
  await page.waitForTimeout(2_600);
  await page.getByRole("textbox", { name: "Full name" }).fill(generalName);
  await page.getByRole("textbox", { name: "Email address" }).fill(generalEmail);
  await page.getByRole("textbox", { name: "Subject" }).fill(generalSubject);
  await page.getByRole("textbox", { name: "Message" }).fill(generalMessage);
  await page.getByRole("button", { name: "Send message" }).click();
  const generalStatus = page.getByRole("status");
  await expect(generalStatus).toContainText("Your message is with us.");
  const generalReference = (await generalStatus.locator(".font-mono").textContent())?.trim();
  expect(generalReference).toMatch(/^ENQ-\d{4}-\d{4}$/);

  await waitForMail((message) => message.To.some((to) => to.Address === generalEmail));
  const generalRow = await ceo.from("enquiries").select("id,kind,vehicle_id,message").eq("reference", generalReference!).single();
  expect(generalRow.error).toBeNull();
  expect(generalRow.data).toMatchObject({ kind: "enquiry", vehicle_id: null, message: generalMessage });
  const generalAcknowledgements = await ceo.from("notification_log").select("id,status").eq("enquiry_id", generalRow.data!.id).eq("template_key", "enquiry_received");
  expect(generalAcknowledgements.data).toHaveLength(1);
  expect(generalAcknowledgements.data?.[0].status).toBe("sent");
  expect((await mailpitMessages()).messages.filter((message) => message.To.some((to) => to.Address === generalEmail))).toHaveLength(1);

  await page.goto(`/inventory/${vehicle.data!.slug}`);
  await page.getByRole("button", { name: "Not ready? Send me the details" }).click();
  const vehicleDrawer = page.getByRole("dialog", { name: "Send me the details" });
  await expect(vehicleDrawer).toBeVisible();
  await page.waitForTimeout(2_600);
  await vehicleDrawer.getByRole("textbox", { name: "Full name" }).fill(vehicleName);
  await vehicleDrawer.getByRole("textbox", { name: "Email address" }).fill(vehicleEmail);
  await vehicleDrawer.getByRole("button", { name: "Send me the details" }).click();
  const vehicleStatus = vehicleDrawer.getByRole("status");
  await expect(vehicleStatus).toContainText("The details are on their way.");
  const vehicleReference = (await vehicleStatus.locator(".font-mono").textContent())?.trim();
  expect(vehicleReference).toMatch(/^ENQ-\d{4}-\d{4}$/);

  await waitForMail((message) => message.To.some((to) => to.Address === vehicleEmail));
  const vehicleRow = await ceo.from("enquiries").select("id,kind,vehicle_id").eq("reference", vehicleReference!).single();
  expect(vehicleRow.error).toBeNull();
  expect(vehicleRow.data).toMatchObject({ kind: "information", vehicle_id: vehicle.data!.id });
  const vehicleAcknowledgements = await ceo.from("notification_log").select("id,status").eq("enquiry_id", vehicleRow.data!.id).eq("template_key", "information_request");
  expect(vehicleAcknowledgements.data).toHaveLength(1);
  expect(vehicleAcknowledgements.data?.[0].status).toBe("sent");
  expect((await mailpitMessages()).messages.filter((message) => message.To.some((to) => to.Address === vehicleEmail))).toHaveLength(1);

  await signIn(page);
  await page.goto("/ceo/enquiries?status=open");
  const search = page.getByRole("searchbox", { name: "Search enquiries" });
  await search.fill(generalName);
  await page.getByRole("button", { name: "Apply" }).click();
  const table = page.getByRole("region", { name: "Enquiries, newest first" });
  await expect(table).toContainText(generalReference!);
  await search.fill(generalReference!);
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(table).toContainText(generalReference!);
  const statusNav = page.getByRole("navigation", { name: "Filter by status" });
  await statusNav.getByRole("link", { name: "New", exact: true }).click();
  const customerLink = page.getByRole("link").filter({ hasText: generalReference! }).first();
  const detailHref = await customerLink.getAttribute("href");
  const detailUrl = new URL(detailHref!, "http://localhost");
  expect(detailUrl.searchParams.get("status")).toBe("new");
  expect(detailUrl.searchParams.get("q")).toBe(generalReference);
  await customerLink.click();

  await expect(page).toHaveURL(/status=new.*q=/);
  await expect(page.getByText(generalName)).toBeVisible();
  await expect(page.getByText(generalMessage)).toBeVisible();
  await expect(page.getByText("A quotation is not required unless the CEO chooses to prepare one.")).toBeVisible();

  await page.getByLabel("Status", { exact: true }).selectOption("contacted");
  await page.getByLabel("Owner", { exact: true }).selectOption(TEST.sales.id);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  const updated = await ceo.from("enquiries").select("status,assigned_to").eq("id", generalRow.data!.id).single();
  expect(updated.data).toEqual({ status: "contacted", assigned_to: TEST.sales.id });

  await page.getByRole("link", { name: "Back to enquiries" }).click();
  await expect(page).toHaveURL(/status=new.*q=/);
  await expect(page.getByText("No enquiries match these filters.")).toBeVisible();
  await page.getByRole("navigation", { name: "Filter by status" }).getByRole("link", { name: "Contacted", exact: true }).click();
  await page.getByLabel("Filter by owner").selectOption(TEST.sales.id);
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("region", { name: "Enquiries, newest first" })).toContainText(generalReference!);

  await page.getByRole("link").filter({ hasText: generalReference! }).first().click();
  await expect(page.getByLabel("Recipient")).toHaveValue(generalEmail);
  await page.setViewportSize({ width: 390, height: 844 });
  const replyMessage = "Thanks for reaching out. Our team can help with your export questions.";
  await page.getByLabel("Message", { exact: true }).fill(replyMessage);
  await page.getByRole("button", { name: "Preview email" }).click();
  const emailPreview = page.frameLocator('iframe[title="Customer email preview"]');
  await expect(emailPreview.locator('img[alt="Raptors Auto Group"]')).toBeVisible();
  await expect(emailPreview.locator("body")).toContainText(replyMessage);
  const dimensions = await emailPreview.locator("body").evaluate((body) => ({
    clientWidth: body.ownerDocument.documentElement.clientWidth,
    scrollWidth: body.ownerDocument.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth + 1);

  const replySubject = await page.getByLabel("Subject", { exact: true }).inputValue();
  const idempotencyKey = await page.locator('input[name="idempotency_key"]').inputValue();
  const service = serviceClient();
  const failedCommunication = await service.from("customer_communications").insert({
    kind: "manual_reply",
    status: "failed",
    enquiry_id: generalRow.data!.id,
    to_email: generalEmail,
    subject: replySubject,
    text_body: "Previous attempt failed.",
    html_body: "<p>Previous attempt failed.</p>",
    provider: "none",
    provider_id: null,
    error: "Simulated prior transport failure.",
    sent_by: TEST.ceo.id,
    idempotency_key: idempotencyKey,
  }).select("id").single();
  expect(failedCommunication.error).toBeNull();
  await page.getByRole("button", { name: "Send email", exact: true }).click();
  await expect(page.getByText("Email sent and recorded in the enquiry communication history.", { exact: true })).toBeVisible({ timeout: 30_000 });
  await waitForMail((message) =>
    message.To.some((to) => to.Address === generalEmail) && message.Subject === replySubject,
  );
  await expect(page.getByText("Manual email sent")).toBeVisible();
  const communication = await ceo
    .from("customer_communications")
    .select("id,status,to_email,subject,html_body,text_body,error")
    .eq("enquiry_id", generalRow.data!.id)
    .eq("kind", "manual_reply");
  expect(communication.data).toHaveLength(1);
  expect(communication.data?.[0]).toMatchObject({
    id: failedCommunication.data!.id,
    status: "sent",
    to_email: generalEmail,
    subject: replySubject,
    error: null,
  });
  expect(communication.data?.[0].html_body).toContain("/brand/lockup-light.png");
  expect(communication.data?.[0].text_body).toContain(replyMessage);

  await expect(page.getByRole("button", { name: "Send email", exact: true })).toBeDisabled();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("");
  expect(await page.locator('input[name="idempotency_key"]').inputValue()).not.toBe(idempotencyKey);
  expect((await mailpitMessages()).messages.filter((message) => message.To.some((to) => to.Address === generalEmail))).toHaveLength(2);
  const finalRows = await ceo.from("enquiries").select("id").eq("reference", generalReference!);
  expect(finalRows.data).toHaveLength(1);
  const finalAcknowledgements = await ceo.from("notification_log").select("id").eq("enquiry_id", generalRow.data!.id).eq("template_key", "enquiry_received");
  expect(finalAcknowledgements.data).toHaveLength(1);
  const finalCommunications = await ceo.from("customer_communications").select("id").eq("enquiry_id", generalRow.data!.id).eq("kind", "manual_reply");
  expect(finalCommunications.data).toHaveLength(1);
});
