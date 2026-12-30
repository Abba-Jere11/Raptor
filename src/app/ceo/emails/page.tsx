import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MailComposer } from "@/app/ceo/emails/MailComposer";
import { MailConversationActions, MailStarButton } from "@/app/ceo/emails/MailConversationActions";
import type { MailAttachmentSource } from "@/app/ceo/emails/actions";
import { MailVehiclePhoto } from "@/components/portal/MailVehiclePhoto";
import { requireStaff } from "@/lib/auth";
import type { Customer, CustomerCommunication, Enquiry, EnquiryEvent, MailAttachment, MailConversation, MailConversationState, MailDraft, NotificationLogEntry, Quote, SourcingDetails, Vehicle } from "@/lib/db/types";
import { ENQUIRY_CATEGORY_LABEL, enquiryCategory, isEnquiryCategory, SOURCING_FIELDS, type EnquiryCategory } from "@/lib/enquiries";
import { escapeHtml } from "@/lib/email/render";
import { env } from "@/lib/env";
import { formatMoney } from "@/lib/format";
import { BRAND_LOGOS } from "@/lib/brand";
import type { MailEnquiry } from "@/lib/mail-enquiries";
import { dedupeMailRecipientFields, isMailFolder, type MailFolder } from "@/lib/mail";
import { sanitizeMailHtml } from "@/lib/mail-content";
import { buildMailTimeline } from "@/lib/mail-reader";
import { loadVehicleEmailImages } from "@/lib/media/cover";
import { ENQUIRY_STATUS_LABEL, vehicleTitle } from "@/lib/quotes";
import { routes } from "@/lib/routes";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "CEO · Emails" };
export const dynamic = "force-dynamic";

type Category = EnquiryCategory | "all" | "other";
type MailVehicle = MailEnquiry["vehicle"];
type MailEntry = {
  conversation: MailConversation;
  enquiry: MailEnquiry | null;
  customer: Customer | null;
  latest: CustomerCommunication | null;
  messages: CustomerCommunication[];
  state: MailConversationState | null;
};
const CATEGORIES: { value: Category; label: string }[] = [
  { value: "all", label: "All Mail" },
  { value: "general", label: "General Enquiries" },
  { value: "sourcing", label: "Vehicle Sourcing" },
  { value: "quote", label: "Quote Requests" },
  { value: "vehicle", label: "Vehicle Enquiries" },
  { value: "other", label: "External" },
];

function mailHref(category: Category, query: string, enquiry?: string, folder?: MailFolder, conversation?: string, draft?: string, compose?: boolean) {
  const params = new URLSearchParams();
  if (category !== "all") params.set("category", category);
  if (query) params.set("q", query);
  if (enquiry) params.set("enquiry", enquiry);
  if (folder && folder !== "all") params.set("folder", folder);
  if (conversation) params.set("conversation", conversation);
  if (draft) params.set("draft", draft);
  if (compose) params.set("compose", "1");
  const search = params.toString();
  return search ? `${routes.ceo.mail}?${search}` : routes.ceo.mail;
}

type ComposeMode = "compose" | "reply" | "replyAll" | "forward";

function isComposeMode(value: string | undefined): value is ComposeMode {
  return value === "compose" || value === "reply" || value === "replyAll" || value === "forward";
}

function replySubject(subject: string, prefix: "Re" | "Fwd") {
  const clean = subject.trim();
  return new RegExp(`^${prefix}:`, "i").test(clean) ? clean : `${prefix}: ${clean}`;
}

function quoteEmailHtml({
  mode,
  from,
  date,
  subject,
  body,
  bodyHtml,
}: {
  mode: "reply" | "replyAll" | "forward";
  from: string;
  date: string;
  subject: string;
  body: string;
  bodyHtml?: string | null;
}) {
  const label = mode === "forward" ? "Forwarded message" : "Original message";
  const quotedBody = bodyHtml
    ? sanitizeMailHtml(bodyHtml)
    : escapeHtml(body).replace(/\r\n|\r|\n/g, "<br>");
  return sanitizeMailHtml(
    `<p><br></p><p>-------- ${label} --------</p><p>From: ${escapeHtml(from)}<br>Date: ${escapeHtml(date)}<br>Subject: ${escapeHtml(subject)}</p><blockquote>${quotedBody}</blockquote>`,
  );
}

function dateTime(value: string) {
  return new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function listDate(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function title(row: MailEnquiry) {
  return row.enquiry.subject || ENQUIRY_CATEGORY_LABEL[enquiryCategory(row.enquiry)];
}

function MailIcon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const paths: Record<string, string> = {
    mail: "M3 5h18v14H3z M3 6l9 7 9-7",
    globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2c3 3 4 6 4 10s-1 7-4 10c-3-3-4-6-4-10s1-7 4-10Z",
    chat: "M4 5h16v11H9l-5 3V5Z",
    car: "M4 14l2-6h12l2 6v5h-2v-2H6v2H4v-5Zm1 0h14M7 16h.01M17 16h.01",
    tag: "M3 12 12 3h7l2 2v7l-9 9L3 12Zm13-5h.01",
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4 4",
    star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2",
    send: "m3 3 18 9-18 9 3-9-3-9Zm3 9h15",
    file: "M5 3h9l5 5v13H5V3Zm9 0v5h5",
    archive: "M3 4h18v4H3zM5 8v12h14V8M9 12h6",
    trash: "M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 10v7m4-7v7",
    spam: "M12 3 3 8v8l9 5 9-5V8l-9-5Zm0 5v5m0 3h.01",
    compose: "m4 20 4-.8L20 7l-3-3L5 16l-1 4Zm11-14 3 3",
    reply: "m9 8-5 4 5 4M4 12h9c4 0 6 2 7 5",
    replyAll: "m10 8-5 4 5 4M6 8l-4 4 4 4m-1-4h9c4 0 6 2 7 5",
    forward: "m15 8 5 4-5 4m5-4h-9c-4 0-6 2-7 5",
    print: "M6 9V3h12v6M6 17H4V9h16v8h-2M6 14h12v7H6zM17 11h.01",
    share: "M14 4h6v6m0-6-9 9M18 13v6H4V6h6",
    more: "M12 5h.01M12 12h.01M12 19h.01",
    attachment: "m8 12 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l8-8",
    bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
    arrow: "m6 9 6 6 6-6",
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const CATEGORY_ICONS: Record<Category, string> = {
  all: "mail", general: "chat", sourcing: "car", quote: "tag", vehicle: "search", other: "mail",
};

const FOLDERS: { value: MailFolder; label: string; icon: string }[] = [
  { value: "starred", label: "Starred", icon: "star" },
  { value: "snoozed", label: "Snoozed", icon: "clock" },
  { value: "sent", label: "Sent", icon: "send" },
  { value: "drafts", label: "Drafts", icon: "file" },
  { value: "archive", label: "Archive", icon: "archive" },
  { value: "trash", label: "Trash", icon: "trash" },
  { value: "spam", label: "Spam", icon: "spam" },
] as const;

export default async function MailPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; enquiry?: string; conversation?: string; folder?: string; draft?: string; compose?: string; mode?: string; document?: string }>;
}) {
  const { staff } = await requireStaff(["ceo"]);
  const params = await searchParams;
  const category: Category = isEnquiryCategory(params.category) ? params.category : params.category === "other" ? "other" : "all";
  const folder: MailFolder = isMailFolder(params.folder) ? params.folder : "all";
  const query = (params.q ?? "").trim().slice(0, 200);
  const supabase = await createClient();
  const admin = createAdminClient();
  const enquiries: Enquiry[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await supabase.from("enquiries").select("*").order("created_at", { ascending: false }).order("id").range(offset, offset + 999);
    if (result.error) throw new Error(`Could not load enquiries: ${result.error.message}`);
    enquiries.push(...result.data);
    if (result.data.length < 1000) break;
  }

  const customerIds = [...new Set(enquiries.map((row) => row.customer_id))];
  const vehicleIds = [...new Set(enquiries.flatMap((row) => row.vehicle_id ? [row.vehicle_id] : []))];
  const sourcingIds = enquiries.filter((row) => enquiryCategory(row) === "sourcing").map((row) => row.id);
  const customers: Customer[] = [];
  const vehicles: NonNullable<MailVehicle>[] = [];
  const sourcing: (SourcingDetails & { enquiry_id: string })[] = [];
  for (let offset = 0; offset < Math.max(customerIds.length, vehicleIds.length, sourcingIds.length); offset += 100) {
    const customerBatch = customerIds.slice(offset, offset + 100);
    const vehicleBatch = vehicleIds.slice(offset, offset + 100);
    const sourcingBatch = sourcingIds.slice(offset, offset + 100);
    const [customerResult, vehicleResult, sourcingResult] = await Promise.all([
      customerBatch.length ? supabase.from("customers").select("*").in("id", customerBatch) : Promise.resolve({ data: [], error: null }),
      vehicleBatch.length ? supabase.from("vehicles").select("id,year,make,model,trim,stock_number").in("id", vehicleBatch) : Promise.resolve({ data: [], error: null }),
      sourcingBatch.length ? supabase.from("enquiry_sourcing_details").select("*").in("enquiry_id", sourcingBatch) : Promise.resolve({ data: [], error: null }),
    ]);
    if (customerResult.error) throw new Error(`Could not load enquiry customers: ${customerResult.error.message}`);
    if (vehicleResult.error) throw new Error(`Could not load enquiry vehicles: ${vehicleResult.error.message}`);
    if (sourcingResult.error) throw new Error(`Could not load sourcing details: ${sourcingResult.error.message}`);
    customers.push(...customerResult.data);
    vehicles.push(...vehicleResult.data);
    sourcing.push(...sourcingResult.data);
  }

  const customerMap = new Map(customers.map((row) => [row.id, row]));
  const vehicleMap = new Map(vehicles.map((row) => [row.id, row]));
  const sourcingMap = new Map(sourcing.map((row) => [row.enquiry_id, row]));
  const rows: MailEnquiry[] = enquiries.map((enquiry) => {
    const customer = customerMap.get(enquiry.customer_id);
    if (!customer) throw new Error(`The customer for enquiry ${enquiry.reference} could not be loaded.`);
    return {
      enquiry, customer,
      vehicle: enquiry.vehicle_id ? vehicleMap.get(enquiry.vehicle_id) ?? null : null,
      sourcing: sourcingMap.get(enquiry.id) ?? null,
    };
  });

  const conversationRows: MailConversation[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await admin.from("mail_conversations").select("*").order("updated_at", { ascending: false }).range(offset, offset + 999);
    if (result.error) throw new Error(`Could not load mail conversations: ${result.error.message}`);
    conversationRows.push(...result.data);
    if (result.data.length < 1000) break;
  }
  const stateRows: MailConversationState[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await admin.from("mail_conversation_states").select("*").eq("staff_id", staff.id).range(offset, offset + 999);
    if (result.error) throw new Error(`Could not load mail folder state: ${result.error.message}`);
    stateRows.push(...result.data);
    if (result.data.length < 1000) break;
  }
  const drafts: MailDraft[] = [];
  for (let offset = 0; ; offset += 1000) {
    const result = await admin.from("mail_drafts").select("*").eq("created_by", staff.id)
      .order("updated_at", { ascending: false }).range(offset, offset + 999);
    if (result.error) throw new Error(`Could not load mail drafts: ${result.error.message}`);
    drafts.push(...result.data);
    if (result.data.length < 1000) break;
  }
  const conversationIds = conversationRows.map((conversation) => conversation.id);
  const allCommunications: CustomerCommunication[] = [];
  for (let index = 0; index < conversationIds.length; index += 100) {
    const batch = conversationIds.slice(index, index + 100);
    for (let offset = 0; ; offset += 1000) {
      const result = await admin.from("customer_communications").select("*").in("mail_conversation_id", batch)
        .order("created_at", { ascending: false }).range(offset, offset + 999);
      if (result.error) throw new Error(`Could not load mail messages: ${result.error.message}`);
      allCommunications.push(...result.data);
      if (result.data.length < 1000) break;
    }
  }

  const extraCustomerIds = [...new Set(conversationRows.flatMap((conversation) =>
    conversation.customer_id && !customerMap.has(conversation.customer_id) ? [conversation.customer_id] : [],
  ))];
  if (extraCustomerIds.length) {
    for (let offset = 0; offset < extraCustomerIds.length; offset += 100) {
      const result = await admin.from("customers").select("*").in("id", extraCustomerIds.slice(offset, offset + 100));
      if (result.error) throw new Error(`Could not load mail customers: ${result.error.message}`);
      for (const customer of result.data) customerMap.set(customer.id, customer);
    }
  }
  const enquiryById = new Map(rows.map((row) => [row.enquiry.id, row]));
  const statesByConversation = new Map(stateRows.map((state) => [state.mail_conversation_id, state]));
  const messagesByConversation = new Map<string, CustomerCommunication[]>();
  for (const message of allCommunications) {
    if (!message.mail_conversation_id) continue;
    const messages = messagesByConversation.get(message.mail_conversation_id) ?? [];
    messages.push(message);
    messagesByConversation.set(message.mail_conversation_id, messages);
  }
  const entries: MailEntry[] = conversationRows.map((conversation) => {
    const messages = messagesByConversation.get(conversation.id) ?? [];
    const enquiry = conversation.enquiry_id ? enquiryById.get(conversation.enquiry_id) ?? null : null;
    return {
      conversation,
      enquiry,
      customer: (enquiry?.customer ?? (conversation.customer_id ? customerMap.get(conversation.customer_id) : null)) ?? null,
      latest: messages[0] ?? null,
      messages,
      state: statesByConversation.get(conversation.id) ?? null,
    };
  });
  const now = new Date().getTime();
  const isSnoozed = (entry: MailEntry) => Boolean(entry.state?.snoozed_until && Date.parse(entry.state.snoozed_until) > now);
  const isArchived = (entry: MailEntry) => Boolean(entry.state?.archived_at);
  const isTrashed = (entry: MailEntry) => Boolean(entry.state?.trashed_at);
  const isSpam = (entry: MailEntry) => Boolean(entry.state?.spam_at);
  const matchesFolder = (entry: MailEntry) => {
    switch (folder) {
      case "starred": return Boolean(entry.state?.is_starred) && !isTrashed(entry) && !isSpam(entry);
      case "snoozed": return isSnoozed(entry) && !isTrashed(entry) && !isSpam(entry);
      case "sent": return entry.messages.some((message) => message.direction === "outbound" && message.status === "sent") && !isTrashed(entry) && !isSpam(entry);
      case "archive": return isArchived(entry);
      case "trash": return isTrashed(entry);
      case "spam": return isSpam(entry);
      case "drafts": return false;
      case "all": return !isArchived(entry) && !isTrashed(entry) && !isSpam(entry) && !isSnoozed(entry);
    }
  };
  const entryCategory = (entry: MailEntry): Category => entry.enquiry ? enquiryCategory(entry.enquiry.enquiry) : "other";
  const searchEntry = (entry: MailEntry) => [
    entry.customer?.name,
    entry.customer?.email,
    entry.conversation.subject,
    entry.latest?.subject,
    entry.latest?.text_body,
    entry.latest?.from_email,
    entry.latest?.to_email,
    ...(entry.latest?.to_emails ?? []),
    ...(entry.latest?.cc_emails ?? []),
    entry.enquiry?.enquiry.reference,
    entry.enquiry?.enquiry.message,
    entry.enquiry?.enquiry.vehicle_snapshot,
    entry.enquiry?.vehicle ? vehicleTitle(entry.enquiry.vehicle) : null,
    ...(entry.enquiry?.sourcing ? SOURCING_FIELDS.map(([key]) => entry.enquiry?.sourcing?.[key]) : []),
  ].filter(Boolean).join(" ").toLocaleLowerCase();
  const filtered = entries.filter((entry) => matchesFolder(entry)
    && (category === "all" || entryCategory(entry) === category)
    && (!query || searchEntry(entry).includes(query.toLocaleLowerCase())));
  const selectedEntry = params.conversation
    ? entries.find((entry) => entry.conversation.id === params.conversation)
    : params.enquiry
      ? entries.find((entry) => entry.enquiry?.enquiry.id === params.enquiry)
      : filtered[0];
  if ((params.conversation || params.enquiry) && !selectedEntry) notFound();
  const selected = selectedEntry?.enquiry ?? null;
  const selectedDraft = params.draft ? drafts.find((draft) => draft.id === params.draft) : null;
  if (params.draft && !selectedDraft) notFound();
  const showComposer = params.compose === "1" || Boolean(selectedDraft);
  const requestedComposeMode: ComposeMode = isComposeMode(params.mode) ? params.mode : "compose";
  const composeMode: ComposeMode = selectedDraft?.compose_mode ?? requestedComposeMode;
  let officeAttachment: MailAttachmentSource | null = null;
  let officeRecipient: string | null = null;
  let officeSubject = "";
  if (params.document && showComposer && !selectedDraft && /^[0-9a-f-]{36}$/i.test(params.document)) {
    const { data: officeDocument } = await supabase.from("documents").select("id, title, reference, customer_id, current_version_id").eq("id", params.document).maybeSingle();
    if (officeDocument?.current_version_id) {
      const { data: version } = await supabase.from("document_versions").select("storage_path").eq("id", officeDocument.current_version_id).maybeSingle();
      if (version?.storage_path) {
        officeAttachment = {
          id: officeDocument.id,
          kind: "business_document",
          label: officeDocument.reference ?? officeDocument.title,
          details: officeDocument.title,
        };
        officeSubject = officeDocument.reference ? `${officeDocument.title} (${officeDocument.reference})` : officeDocument.title;
        if (officeDocument.customer_id) {
          const { data: customer } = await supabase.from("customers").select("email").eq("id", officeDocument.customer_id).maybeSingle();
          officeRecipient = customer?.email ?? null;
        }
      }
    }
  }
  const visibleDrafts = folder === "drafts"
    ? drafts.filter((draft) => !query || [draft.subject, draft.text_body, ...draft.to_emails, ...draft.cc_emails].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase()))
    : [];
  const composerEnquiry = params.enquiry || params.conversation ? selected : null;

  let communications: CustomerCommunication[] = [];
  let notifications: NotificationLogEntry[] = [];
  let enquiryEvents: EnquiryEvent[] = [];
  let linkedQuotes: Pick<Quote, "id" | "number" | "status" | "revision">[] = [];
  let replyVehicle: Vehicle | null = null;
  let replyImages: Awaited<ReturnType<typeof loadVehicleEmailImages>> = { primary: null, additional: [] };
  let readingAttachments: MailAttachment[] = [];
  let draftAttachments: MailAttachment[] = [];
  let attachmentSources: MailAttachmentSource[] = [];
  if (selected && selectedEntry) {
    const [communicationResult, notificationResult, quotesResult, eventResult] = await Promise.all([
      admin.from("customer_communications").select("*").eq("mail_conversation_id", selectedEntry.conversation.id).order("created_at", { ascending: true }),
      supabase.from("notification_log").select("*").eq("enquiry_id", selected.enquiry.id).eq("audience", "customer").eq("is_test", false).order("at", { ascending: true }),
      supabase.from("quotes").select("id,number,status,revision").eq("enquiry_id", selected.enquiry.id).order("created_at", { ascending: false }),
      supabase.from("enquiry_events").select("*").eq("enquiry_id", selected.enquiry.id).order("at", { ascending: true }),
    ]);
    if (communicationResult.error) throw new Error(`Could not load communication history: ${communicationResult.error.message}`);
    if (notificationResult.error) throw new Error(`Could not load email notifications: ${notificationResult.error.message}`);
    if (quotesResult.error) throw new Error(`Could not load enquiry quotations: ${quotesResult.error.message}`);
    if (eventResult.error) throw new Error(`Could not load enquiry activity: ${eventResult.error.message}`);
    communications = communicationResult.data;
    notifications = notificationResult.data;
    enquiryEvents = eventResult.data;
    linkedQuotes = quotesResult.data;
    if (communications.length) {
      const attachmentResult = await admin.from("mail_attachments").select("*")
        .in("communication_id", communications.map((message) => message.id)).order("created_at");
      if (attachmentResult.error) throw new Error(`Could not load message attachments: ${attachmentResult.error.message}`);
      readingAttachments = attachmentResult.data;
    }
    if (selected.enquiry.vehicle_id) {
      const vehicleResult = await supabase.from("vehicles").select("*").eq("id", selected.enquiry.vehicle_id).maybeSingle();
      if (vehicleResult.error) throw new Error(`Could not load vehicle: ${vehicleResult.error.message}`);
      replyVehicle = vehicleResult.data;
      if (replyVehicle) replyImages = await loadVehicleEmailImages(replyVehicle.id, env.siteUrl);
    }
  } else if (selectedEntry) {
    communications = selectedEntry.messages.slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
    if (communications.length) {
      const attachmentResult = await admin.from("mail_attachments").select("*")
        .in("communication_id", communications.map((message) => message.id)).order("created_at");
      if (attachmentResult.error) throw new Error(`Could not load message attachments: ${attachmentResult.error.message}`);
      readingAttachments = attachmentResult.data;
    }
  }
  if (selectedDraft) {
    const attachmentResult = await admin.from("mail_attachments").select("*")
      .eq("draft_id", selectedDraft.id).eq("created_by", staff.id).order("created_at");
    if (attachmentResult.error) throw new Error(`Could not load draft attachments: ${attachmentResult.error.message}`);
    draftAttachments = attachmentResult.data;
  }
  if (showComposer) {
    const [quotesResult, invoicesResult, mediaResult] = await Promise.all([
      admin.from("quotes").select("id,number,vehicle_id,pdf_path").not("pdf_path", "is", null).order("created_at", { ascending: false }).limit(100),
      admin.from("invoices").select("id,number,pdf_path").not("pdf_path", "is", null).order("created_at", { ascending: false }).limit(100),
      admin.from("vehicle_media").select("id,vehicle_id,alt_text,rendition_path,thumb_path")
        .eq("kind", "photo").eq("status", "ready").eq("visibility", "public").limit(200),
    ]);
    if (quotesResult.error) throw new Error(`Could not load quotation attachments: ${quotesResult.error.message}`);
    if (invoicesResult.error) throw new Error(`Could not load invoice attachments: ${invoicesResult.error.message}`);
    if (mediaResult.error) throw new Error(`Could not load inventory photo attachments: ${mediaResult.error.message}`);
    const sourceVehicleIds = [...new Set(quotesResult.data.flatMap((quote) => quote.vehicle_id ? [quote.vehicle_id] : [])
      .concat(mediaResult.data.map((media) => media.vehicle_id)))];
    for (let offset = 0; offset < sourceVehicleIds.length; offset += 100) {
      const result = await admin.from("vehicles").select("id,year,make,model,trim,stock_number")
        .in("id", sourceVehicleIds.slice(offset, offset + 100));
      if (result.error) throw new Error(`Could not load attachment vehicle details: ${result.error.message}`);
      for (const vehicle of result.data) vehicleMap.set(vehicle.id, vehicle);
    }
    attachmentSources = [
      ...quotesResult.data.map((quote) => {
        const vehicle = quote.vehicle_id ? vehicleMap.get(quote.vehicle_id) : null;
        return {
          id: quote.id,
          kind: "quotation" as const,
          label: `Quotation ${quote.number || quote.id.slice(0, 8)}`,
          details: vehicle ? vehicleTitle(vehicle) : "Issued PDF",
        };
      }),
      ...invoicesResult.data.map((invoice) => ({
        id: invoice.id,
        kind: "invoice" as const,
        label: `Invoice ${invoice.number || invoice.id.slice(0, 8)}`,
        details: "Issued PDF",
      })),
      ...mediaResult.data.flatMap((media) => {
        const vehicle = vehicleMap.get(media.vehicle_id);
        if (!vehicle || (!media.rendition_path && !media.thumb_path)) return [];
        return [{
          id: media.id,
          kind: "vehicle_image" as const,
          label: `Vehicle photo · ${vehicleTitle(vehicle)}`,
          details: media.alt_text || vehicle.stock_number || "Inventory image",
        }];
      }),
    ];
  }

  const activeEntries = entries.filter((entry) => !isArchived(entry) && !isTrashed(entry) && !isSpam(entry) && !isSnoozed(entry));
  const counts = Object.fromEntries(CATEGORIES.map((item) => [item.value,
    item.value === "all" ? activeEntries.length : activeEntries.filter((entry) => entryCategory(entry) === item.value).length,
  ]));
  const folderCounts: Record<MailFolder, number> = {
    all: activeEntries.length,
    starred: entries.filter((entry) => entry.state?.is_starred && !isTrashed(entry) && !isSpam(entry)).length,
    snoozed: entries.filter((entry) => isSnoozed(entry) && !isTrashed(entry) && !isSpam(entry)).length,
    sent: entries.filter((entry) => entry.messages.some((message) => message.direction === "outbound" && message.status === "sent") && !isTrashed(entry) && !isSpam(entry)).length,
    drafts: drafts.length,
    archive: entries.filter(isArchived).length,
    trash: entries.filter(isTrashed).length,
    spam: entries.filter(isSpam).length,
  };
  const selectedSubject = selected ? title(selected) : selectedEntry?.latest?.subject || selectedEntry?.conversation.subject || "Email";
  const selectedSender = selected
    ? selected.customer.name
    : selectedEntry?.latest?.direction === "outbound"
      ? "Raptors Auto Group"
      : selectedEntry?.latest?.from_email || selectedEntry?.customer?.name || "External contact";
  const selectedSenderEmail = selected
    ? selected.customer.email
    : selectedEntry?.latest?.from_email || selectedEntry?.customer?.email || "";
  const selectedContactEmail = selectedEntry?.customer?.email
    || (selectedEntry?.latest?.direction === "outbound"
      ? selectedEntry.latest.to_emails.join(", ") || selectedEntry.latest.to_email
      : selectedEntry?.latest?.from_email)
    || "—";
  const selectedMessage = selected?.enquiry.message || selectedEntry?.latest?.text_body || "No message content is available.";
  const readerDate = selected
    ? selected.enquiry.created_at
    : selectedEntry?.latest?.sent_at ?? selectedEntry?.latest?.created_at ?? selectedEntry?.conversation.created_at;
  const selectedCategory = selected ? enquiryCategory(selected.enquiry) : null;
  const selectedOrigin = selected
    ? selected.enquiry.source_path?.startsWith("/contact") ? "Contact" : selectedCategory === "general" ? "General Enquiry" : "Raptors Website"
    : "External";
  const timeline = buildMailTimeline({
    communications,
    notifications,
    enquiryEvents,
    omitCommunicationId: selected ? undefined : selectedEntry?.latest?.id,
  });
  const sourcingBudget = selected?.sourcing?.budget
    ? [selected.sourcing.budget, selected.sourcing.budget_currency].filter(Boolean).join(" ")
    : "";
  const sourcingMaximum = selected?.sourcing?.budget_max
    ? [selected.sourcing.budget_max, selected.sourcing.budget_currency].filter(Boolean).join(" ")
    : "";
  const sourcingRows = selected?.sourcing ? [
    { label: "Make", value: selected.sourcing.make },
    { label: "Model", value: selected.sourcing.model },
    { label: "Variant or trim", value: selected.sourcing.variant },
    { label: "Year or range", value: selected.sourcing.year_preference },
    { label: "Budget", value: sourcingBudget || null },
    { label: "Budget currency", value: !sourcingBudget && !sourcingMaximum ? selected.sourcing.budget_currency : null },
    { label: "Maximum budget", value: sourcingMaximum || null },
    { label: "Condition", value: selected.sourcing.condition },
    { label: "Body style", value: selected.sourcing.body_style },
    { label: "Mileage preference", value: selected.sourcing.mileage },
    { label: "Color preference", value: selected.sourcing.color },
    { label: "Destination", value: selected.sourcing.destination },
    { label: "Destination country", value: selected.sourcing.destination_country },
    { label: "Destination port", value: selected.sourcing.destination_port },
    { label: "Preferred timeframe", value: selected.sourcing.timeframe },
  ].filter((field): field is { label: string; value: string } => Boolean(field.value?.trim())) : [];
  const canOpenPublicListing = Boolean(replyVehicle && ["available", "reserved", "sold"].includes(replyVehicle.status));
  const inboundReplyTarget = [...communications].reverse().find((item) => item.direction === "inbound") ?? null;
  const forwardTarget = communications.at(-1) ?? null;
  const composeTarget = composeMode === "forward" ? forwardTarget : inboundReplyTarget;
  const ownEmail = (process.env.EMAIL_FROM ?? "no-reply@raptors.local").trim().toLowerCase();
  const replyTo = composeMode === "forward"
    ? []
    : [composeTarget?.from_email || selected?.customer.email || selectedEntry?.customer?.email || selectedEntry?.latest?.from_email || ""].filter(Boolean);
  const replyCc = composeMode === "replyAll" && composeTarget
    ? [
      ...composeTarget.to_emails,
      ...composeTarget.cc_emails,
    ].filter((email) => email.toLowerCase() !== ownEmail && !replyTo.some((recipient) => recipient.toLowerCase() === email.toLowerCase()))
    : [];
  const replyRecipients = dedupeMailRecipientFields(replyTo, replyCc, []);
  const quoteFrom = composeTarget
    ? composeTarget.from_email
      || (composeTarget.direction === "inbound" ? selected?.customer.email : ownEmail)
      || selected?.customer.email
      || "Customer"
    : selected?.customer.email || "Customer";
  const quoteSubject = composeTarget?.subject || selected?.enquiry.subject || selectedEntry?.conversation.subject || selectedSubject;
  const quoteDate = composeTarget
    ? dateTime(composeTarget.sent_at ?? composeTarget.created_at)
    : selected?.enquiry.created_at ? dateTime(selected.enquiry.created_at) : "";
  const quoteBody = composeTarget?.text_body || selected?.enquiry.message || selectedEntry?.latest?.text_body || "";
  const initialQuoteHtml = composeMode !== "compose" && !selectedDraft
    ? quoteEmailHtml({
      mode: composeMode,
      from: quoteFrom,
      date: quoteDate,
      subject: quoteSubject,
      body: quoteBody,
      bodyHtml: composeTarget?.html_body,
    })
    : "";
  const initialQuoteText = composeMode !== "compose" && !selectedDraft
    ? `\n\n-------- ${composeMode === "forward" ? "Forwarded message" : "Original message"} --------\nFrom: ${quoteFrom}\nDate: ${quoteDate}\nSubject: ${quoteSubject}\n\n${quoteBody}`
    : "";
  const subjectForCompose = composeMode === "reply" || composeMode === "replyAll"
    ? replySubject(quoteSubject, "Re")
    : composeMode === "forward" ? replySubject(quoteSubject, "Fwd") : "";
  const readerHref = selectedEntry
    ? mailHref(category, query, undefined, folder, selectedEntry.conversation.id)
    : mailHref(category, query, undefined, folder);
  const composerActionHref = (action: ComposeMode) => {
    const url = new URL(readerHref, "http://raptors.local");
    url.searchParams.set("compose", "1");
    url.searchParams.set("mode", action);
    return `${url.pathname}${url.search}`;
  };
  return (
    <>
    <main className="min-h-screen bg-white font-sans text-charcoal lg:flex lg:h-dvh lg:min-h-0 lg:overflow-hidden">
      <aside aria-label="Mail sidebar" className="flex min-w-0 flex-col bg-[#1d2023] text-white lg:h-full lg:w-[17.5vw] lg:min-w-[238px] lg:max-w-[320px] lg:shrink-0">
        <div className="shrink-0 px-5 pb-5 pt-4">
          <Link href={routes.ceo.home} className="block" aria-label="Raptors CEO dashboard">
            <Image src={BRAND_LOGOS.onDark} alt="Raptors Auto Group" width={180} height={58} className="mx-auto h-14 w-44 object-contain" priority />
          </Link>
          <Link href={mailHref(category, query, undefined, folder, undefined, undefined, true)} className="mt-6 flex h-[58px] w-full items-center justify-center gap-3 rounded-lg bg-crimson text-sm font-semibold text-white hover:bg-crimson-dark">
            <MailIcon name="compose" className="h-4 w-4" /> Compose
          </Link>
        </div>
        <nav aria-label="Mail categories" tabIndex={0} className="mail-sidebar-scroll min-h-0 flex-1 overflow-y-auto pb-5 pt-2">
          <Link href={mailHref("all", query)} aria-current={category === "all" && folder === "all" ? "page" : undefined}
            className={`mx-1 flex h-12 items-center gap-3 rounded-r-lg border-l-4 px-4 text-[13px] font-semibold ${category === "all" && folder === "all" ? "border-[#ef9e3f] bg-[#a82029] text-white" : "border-transparent text-white/80 hover:bg-white/10"}`}>
            <MailIcon name="mail" /><span className="flex-1">All Mail</span><span>{counts.all}</span>
          </Link>
          <div className="px-5 pt-4">
            <div className="flex items-center gap-3 text-[13px] font-semibold"><MailIcon name="globe" /><span className="flex-1">Website Enquiries</span><MailIcon name="arrow" className="h-3 w-3 rotate-180" /></div>
            <div className="mt-2 space-y-0.5">
              {CATEGORIES.filter((item) => item.value !== "all" && item.value !== "other").map((item) => (
                <Link key={item.value} href={mailHref(item.value, query)} aria-current={category === item.value ? "page" : undefined}
                  className={`flex min-h-9 items-center gap-3 rounded-md pl-4 pr-1 text-[13px] ${category === item.value ? "bg-white/10 font-semibold text-white" : "text-white/80 hover:bg-white/10"}`}>
                  <MailIcon name={CATEGORY_ICONS[item.value]} className="h-[18px] w-[18px] shrink-0" />
                  <span className="min-w-0 flex-1">{item.label}</span><span>{counts[item.value]}</span>
                </Link>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3 text-[13px] font-semibold"><MailIcon name="mail" /><span className="flex-1">Other Sources</span><span>{counts.other}</span></div>
            <Link href={mailHref("other", query)} aria-current={category === "other" ? "page" : undefined}
              className={`mt-2 flex min-h-9 items-center gap-3 rounded-md pl-4 pr-1 text-[13px] ${category === "other" ? "bg-white/10 font-semibold text-white" : "text-white/80 hover:bg-white/10"}`}>
              <MailIcon name="mail" className="h-[18px] w-[18px]" /><span className="flex-1">External</span><span>{counts.other}</span>
            </Link>
            <div className="mt-3 space-y-0.5 border-t border-white/15 pt-3">
              {FOLDERS.map((item) => (
                <Link key={item.value} href={mailHref("all", query, undefined, item.value)} aria-current={folder === item.value ? "page" : undefined}
                  className={`flex min-h-9 items-center gap-3 rounded-md px-2 text-[13px] ${folder === item.value ? "bg-white/10 font-semibold text-white" : "text-white/75 hover:bg-white/10"}`}>
                  <MailIcon name={item.icon} /><span className="flex-1">{item.label}</span>
                  {folderCounts[item.value] > 0 && <span>{folderCounts[item.value]}</span>}
                </Link>
              ))}
            </div>
          </div>
        </nav>
        <Link href={routes.ceo.home} className="flex shrink-0 items-center gap-3 border-t border-white/15 px-5 py-5 text-white hover:bg-white/5">
          <MailIcon name="globe" className="h-7 w-7" />
          <span><span className="block text-xs font-semibold">Raptors Auto Group</span><span className="mt-1 block text-[10px] text-white/60">Global Automotive Solutions</span></span>
        </Link>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:h-full">
        <header className="flex min-h-[94px] shrink-0 items-center gap-4 border-b border-[#e5e7eb] bg-white px-4 py-3 sm:px-7">
          <form action={routes.ceo.mail} className="flex max-w-[960px] min-w-0 flex-1 items-center rounded-full border border-[#dfe2e7] bg-[#edeef1] px-5" role="search">
            <MailIcon name="search" className="h-5 w-5 shrink-0" />
            <label htmlFor="mail-search" className="sr-only">Search emails and enquiries</label>
            <input id="mail-search" name="q" defaultValue={query} placeholder="Search emails, senders, or content..."
              maxLength={200} className="h-[60px] min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" />
            {folder !== "all" && <input type="hidden" name="folder" value={folder} />}
            <label htmlFor="mail-category" className="sr-only">Select email category</label>
            <select id="mail-category" name="category" defaultValue={category}
              className="h-9 max-w-32 border-l border-[#dfe2e7] bg-transparent pl-4 pr-1 text-xs font-semibold outline-none sm:max-w-40">
              {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label === "General Enquiries" ? "General" : item.label}</option>)}
            </select>
          </form>
          <div className="ml-auto flex shrink-0 items-center gap-4">
            <Link href={routes.ceo.inbox} aria-label="Open CEO notifications" title="Open notifications" className="relative grid h-9 w-9 place-items-center text-charcoal hover:text-crimson">
              <MailIcon name="bell" className="h-5 w-5" />
            </Link>
            <Link href={routes.ceo.home} className="hidden shrink-0 items-center gap-2 sm:flex" aria-label="Return to CEO dashboard">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1d2023] text-xs font-semibold text-white">CE</span>
              <span className="text-xs font-semibold">CEO</span><MailIcon name="arrow" className="h-4 w-4" />
            </Link>
          </div>
        </header>
        <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(330px,42%)_minmax(0,1fr)]">
          <section aria-label="Enquiry messages" className="flex min-w-0 flex-col border-b border-[#dfe2e7] bg-[#fafafb] lg:h-full lg:min-h-0 lg:border-b-0 lg:border-r-2">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#e5e7eb] bg-white px-4 py-3 sm:px-5">
              <Link href={mailHref("all", query)} className={`rounded-lg px-4 py-2.5 text-xs font-semibold ${category === "all" ? "bg-crimson text-white" : "bg-[#eceef1] text-charcoal"}`}>All ({counts.all})</Link>
              <Link href={mailHref("all", query)} className={`rounded-lg px-4 py-2.5 text-xs font-semibold ${category !== "other" && category !== "all" ? "bg-crimson text-white" : "bg-[#eceef1] text-charcoal"}`}>Website ({counts.general + counts.sourcing + counts.quote + counts.vehicle})</Link>
              <Link href={mailHref("other", query)} className={`rounded-lg px-4 py-2.5 text-xs font-semibold ${category === "other" ? "bg-crimson text-white" : "bg-[#eceef1] text-charcoal"}`}>Other ({counts.other})</Link>
              <details className="relative ml-auto">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-[#e5e7eb] px-3 py-2.5 text-xs font-semibold [&::-webkit-details-marker]:hidden">Filter <MailIcon name="arrow" className="h-3 w-3" /></summary>
                <div className="absolute right-0 top-full z-10 mt-1 w-44 rounded-lg border border-platinum bg-white p-1 shadow-lg">
                  {CATEGORIES.map((item) => <Link key={item.value} href={mailHref(item.value, query)} className="block rounded-md px-3 py-2 text-xs hover:bg-canvas">{item.label}</Link>)}
                </div>
              </details>
            </div>
            <div tabIndex={0} aria-label="Scroll enquiry list" className="max-h-[28rem] min-h-0 overflow-y-auto lg:max-h-none lg:flex-1">
              {folder === "drafts" ? (
                visibleDrafts.length === 0
                  ? <p className="p-6 text-sm text-slate">No drafts match this search.</p>
                  : <ul>{visibleDrafts.map((draft) => (
                    <li key={draft.id} className="border-b border-[#e8eaed]">
                      <Link href={mailHref("all", query, undefined, "drafts", undefined, draft.id)} className={`block px-4 py-3 hover:bg-[#f1f2f4] ${selectedDraft?.id === draft.id ? "bg-[#f8e4e6]" : ""}`}>
                        <span className="block truncate text-[13px] font-bold">{draft.to_emails.join(", ") || "No recipient"}</span>
                        <span className="mt-1 block truncate text-[13px] font-semibold">{draft.subject || "(no subject)"}</span>
                        <span className="mt-1 block truncate text-xs text-slate">{draft.text_body || "Draft"}</span>
                        <time className="mt-1 block text-[10px] text-slate" dateTime={draft.updated_at}>{listDate(draft.updated_at)}</time>
                      </Link>
                    </li>
                  ))}</ul>
              ) : filtered.length === 0 ? (
                <p className="p-6 text-sm text-slate">{category === "other" && folder === "all" ? "External email receiving has not been configured." : "No mail matches this search."}</p>
              ) : (
                <ul>
                  {filtered.map((entry) => {
                    const active = selectedEntry?.conversation.id === entry.conversation.id;
                    const rowCategory = entry.enquiry ? enquiryCategory(entry.enquiry.enquiry) : "other";
                    const recipientLabel = entry.latest?.direction === "outbound"
                      ? entry.latest.to_emails.join(", ") || entry.latest.to_email
                      : entry.latest?.from_email;
                    const sender = entry.customer?.name || recipientLabel || "External email";
                    const subjectLine = entry.enquiry ? title(entry.enquiry) : entry.latest?.subject || entry.conversation.subject || "(no subject)";
                    const preview = entry.latest?.text_body || entry.enquiry?.enquiry.message || (entry.messages.length ? "" : "Website enquiry");
                    const rowDate = entry.latest?.sent_at ?? entry.latest?.created_at ?? entry.conversation.created_at;
                    return (
                      <li key={entry.conversation.id} className={`relative flex min-h-[76px] items-start border-b border-[#e8eaed] px-3 py-3 hover:bg-[#f1f2f4] ${active ? "rounded-lg bg-[#f8e4e6] before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-crimson after:absolute after:inset-y-2 after:right-0 after:w-1 after:rounded-full after:bg-crimson" : ""}`}>
                        <Link href={mailHref(category, query, undefined, folder, entry.conversation.id)} aria-current={active ? "true" : undefined} className="flex min-w-0 flex-1 items-start gap-2">
                          <span className="min-w-0 flex-1">
                            <span className={`block truncate text-[13px] leading-4 ${entry.state?.is_read ? "font-medium" : "font-bold"}`}>{sender}</span>
                            <span className="mt-0.5 block truncate text-[13px] font-semibold leading-4">{subjectLine}</span>
                            <span className="mt-1 block truncate text-xs text-slate">{preview || entry.latest?.to_email || entry.conversation.subject}</span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <span className={`max-w-[76px] rounded-lg px-2 py-1 text-center text-[10px] font-semibold leading-3 ${rowCategory === "other" ? "bg-[#eceef1] text-charcoal" : "bg-[#f9dddf] text-crimson"}`}>
                              {rowCategory === "other" ? "Other" : `Website (${rowCategory === "sourcing" ? "Sourcing" : rowCategory === "quote" ? "Quote" : rowCategory === "vehicle" ? "Vehicle" : entry.enquiry?.enquiry.source_path?.startsWith("/contact") ? "Contact" : "General"})`}
                            </span>
                            <time className="whitespace-nowrap text-[10px] text-charcoal" dateTime={rowDate}>{listDate(rowDate)}</time>
                          </span>
                        </Link>
                        <MailStarButton conversationId={entry.conversation.id} isStarred={Boolean(entry.state?.is_starred)} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <section aria-label="Selected conversation" tabIndex={0} className="min-w-0 bg-white lg:h-full lg:min-h-0 lg:overflow-y-auto">
            {!selectedEntry ? <p className="p-7 text-sm text-slate">{folder === "drafts" ? "Select a draft to continue composing." : "Select a message to see its conversation."}</p> : (
              <div className="mx-auto max-w-[980px] px-5 pb-8 pt-5 sm:px-7 lg:px-9">
                <header className="space-y-5 border-b border-platinum pb-5">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${selected ? "bg-[#fbe8ea] text-crimson" : "bg-canvas text-charcoal"}`}>
                          {selected ? ENQUIRY_CATEGORY_LABEL[enquiryCategory(selected.enquiry)] : "External"}
                        </span>
                        <span className="rounded-full bg-canvas px-3 py-1 text-[11px] font-medium text-slate">{selectedOrigin}</span>
                        <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${selectedEntry.state?.is_read ? "bg-canvas text-slate" : "bg-[#fff4db] text-[#7a4d00]"}`}>
                          {selectedEntry.state?.is_read ? "Read" : "Unread"}
                        </span>
                        {selected && <span className="font-mono text-[11px] text-slate">{selected.enquiry.reference}</span>}
                      </div>
                      <h1 className="mt-3 break-words font-display text-xl font-semibold leading-7 tracking-tight sm:text-2xl">{selectedSubject}</h1>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 xl:max-w-[460px] xl:justify-end">
                      <MailConversationActions
                        conversationId={selectedEntry.conversation.id}
                        isRead={Boolean(selectedEntry.state?.is_read)}
                        isStarred={Boolean(selectedEntry.state?.is_starred)}
                        snoozed={Boolean(selectedEntry.state?.snoozed_until && Date.parse(selectedEntry.state.snoozed_until) > now)}
                        archived={Boolean(selectedEntry.state?.archived_at)}
                        trashed={Boolean(selectedEntry.state?.trashed_at)}
                        spam={Boolean(selectedEntry.state?.spam_at)}
                      />
                      {selected && <Link href={routes.ceo.enquiry(selected.enquiry.id)} className="rounded-lg border border-platinum px-3 py-2 text-xs font-semibold hover:bg-canvas">Manage enquiry</Link>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ad222d] text-sm font-semibold text-white">
                      {selectedSender.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold">{selectedSender}</p>
                      {selectedSenderEmail && <p className="mt-0.5 break-all text-xs text-slate">{selectedSenderEmail}</p>}
                      <p className="mt-1 text-xs text-slate">
                        {selected ? `Source: ${selectedOrigin}` : `To ${selectedEntry.latest?.to_emails.join(", ") || selectedEntry.latest?.to_email || "—"}`}
                      </p>
                    </div>
                    {readerDate && <time className="text-xs text-slate" dateTime={readerDate}>{dateTime(readerDate)}</time>}
                  </div>
                </header>

                <section aria-label="Customer information" className="mt-5 rounded-xl border border-platinum bg-[#fbfbfc] p-4 sm:p-5">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate">Customer information</h2>
                  <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-slate">Name</dt>
                      <dd className="mt-0.5 break-words font-medium">{selectedEntry.customer?.name || (selectedEntry.latest?.direction === "outbound" ? "External recipient" : selectedSender)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate">Email</dt>
                      <dd className="mt-0.5 break-all font-medium">{selectedContactEmail}</dd>
                    </div>
                    {selectedEntry.customer?.whatsapp && (
                      <div>
                        <dt className="text-xs text-slate">Phone</dt>
                        <dd className="mt-0.5 font-medium">{selectedEntry.customer.whatsapp}</dd>
                      </div>
                    )}
                    {selected && (
                      <>
                        <div>
                          <dt className="text-xs text-slate">Enquiry status</dt>
                          <dd className="mt-0.5 font-medium">{ENQUIRY_STATUS_LABEL[selected.enquiry.status]}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate">Enquiry reference</dt>
                          <dd className="mt-0.5 font-mono text-xs font-medium">{selected.enquiry.reference}</dd>
                        </div>
                      </>
                    )}
                  </dl>
                </section>

                {selectedCategory === "sourcing" && selected && (
                  <section aria-label="Vehicle requirements" className="mt-5">
                    <h2 className="font-display text-base font-semibold">Vehicle requirements</h2>
                    {sourcingRows.length > 0 ? (
                      <dl className="mt-3 grid gap-x-6 gap-y-4 rounded-xl border border-platinum p-4 sm:grid-cols-2 lg:grid-cols-3">
                        {sourcingRows.map(({ label, value }) => (
                          <div key={label} className="min-w-0">
                            <dt className="text-xs text-slate">{label}</dt>
                            <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">{value}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : <p className="mt-2 text-sm text-slate">No structured vehicle requirements were provided.</p>}
                  </section>
                )}

                {(selectedCategory === "vehicle" || selectedCategory === "quote") && selected && (
                  <section aria-label="Vehicle information" className="mt-5 overflow-hidden rounded-xl border border-platinum">
                    <div className="flex items-center justify-between gap-3 border-b border-platinum px-4 py-3">
                      <h2 className="font-display text-base font-semibold">Vehicle information</h2>
                      {replyVehicle?.stock_number && <span className="font-mono text-xs text-slate">{replyVehicle.stock_number}</span>}
                    </div>
                    {replyVehicle ? (
                      <>
                        <MailVehiclePhoto
                          src={replyImages.primary?.url ?? null}
                          alt={vehicleTitle(replyVehicle)}
                          make={replyVehicle.make ?? ""}
                          model={replyVehicle.model ?? ""}
                        />
                        <div className="p-4 sm:p-5">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="font-display text-lg font-semibold">{vehicleTitle(replyVehicle)}</h3>
                              {replyVehicle.trim && <p className="mt-1 text-sm text-slate">{replyVehicle.trim}</p>}
                            </div>
                            {replyVehicle.price_cents > 0 && <p className="text-sm font-semibold tabular">{formatMoney({ cents: replyVehicle.price_cents, currency: replyVehicle.currency })}</p>}
                          </div>
                          <dl className="mt-4 grid gap-x-6 gap-y-3 border-t border-platinum pt-4 text-sm sm:grid-cols-3">
                            <div><dt className="text-xs text-slate">Year</dt><dd className="mt-0.5 font-medium">{replyVehicle.year}</dd></div>
                            <div><dt className="text-xs text-slate">Make</dt><dd className="mt-0.5 font-medium">{replyVehicle.make}</dd></div>
                            <div><dt className="text-xs text-slate">Model</dt><dd className="mt-0.5 font-medium">{replyVehicle.model}</dd></div>
                            {replyVehicle.trim && <div><dt className="text-xs text-slate">Trim / version</dt><dd className="mt-0.5 font-medium">{replyVehicle.trim}</dd></div>}
                            {replyVehicle.stock_number && <div><dt className="text-xs text-slate">Vehicle reference</dt><dd className="mt-0.5 font-mono text-xs font-medium">{replyVehicle.stock_number}</dd></div>}
                          </dl>
                          {canOpenPublicListing && <Link href={routes.vehicle(replyVehicle.slug)} className="mt-4 inline-flex text-sm font-semibold text-crimson underline-offset-4 hover:underline">Open this vehicle listing</Link>}
                        </div>
                      </>
                    ) : (
                      <p className="p-4 text-sm text-slate">{selected.enquiry.vehicle_snapshot || "The linked vehicle record is unavailable."}</p>
                    )}
                  </section>
                )}

                {selected && selectedCategory === "quote" && (
                  <section aria-label="Quotation workflow" className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-platinum p-4">
                    <h2 className="text-sm font-semibold">Quotation workflow</h2>
                    {linkedQuotes.length > 0
                      ? linkedQuotes.map((quote) => <Link key={quote.id} href={routes.ceo.quote(quote.id)} className="rounded-lg border border-platinum px-3 py-2 text-xs font-semibold hover:bg-canvas">{quote.number || `Draft v${quote.revision}`} · {quote.status}</Link>)
                      : <Link href={routes.ceo.enquiry(selected.enquiry.id)} className="rounded-lg border border-platinum px-3 py-2 text-xs font-semibold hover:bg-canvas">Open enquiry to prepare quotation</Link>}
                  </section>
                )}

                {!selected && (
                  <section aria-label="External message details" className="mt-5 rounded-xl border border-platinum bg-[#fbfbfc] p-4 text-sm">
                    <p><span className="text-slate">Direction:</span> {selectedEntry.latest?.direction || "outbound"}</p>
                    <p className="mt-1"><span className="text-slate">Delivery:</span> {selectedEntry.latest?.status || "—"}</p>
                  </section>
                )}

                <section aria-label="Message" className="mt-5">
                  <h2 className="font-display text-base font-semibold">{selectedCategory === "sourcing" ? "Customer message / additional requirements" : "Message"}</h2>
                  <div className="mt-3 rounded-xl border border-platinum bg-white px-4 py-5 sm:px-6">
                    <p className="whitespace-pre-wrap break-words text-sm leading-7 text-charcoal">{selectedMessage}</p>
                  </div>
                </section>

                <section aria-label="Communication history" className="mt-7 border-t border-platinum pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-display text-base font-semibold">Communication history</h2>
                    {timeline.length > 0 && <span className="text-xs text-slate">{timeline.length} {timeline.length === 1 ? "event" : "events"}</span>}
                  </div>
                  {timeline.length === 0 && <p className="mt-3 rounded-lg bg-canvas px-4 py-3 text-sm text-slate">No communication or activity history is recorded.</p>}
                  {timeline.length > 0 && (
                    <ol className="mt-4 space-y-0 border-l border-platinum pl-4 sm:pl-5">
                      {timeline.map((item) => (
                        <li key={item.id} className="relative pb-5 last:pb-0">
                          <span className="absolute -left-[1.34rem] top-1.5 h-2 w-2 rounded-full bg-crimson ring-4 ring-white sm:-left-[1.59rem]" />
                          <div className="rounded-lg bg-[#fbfbfc] p-3 sm:p-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                              <h3 className="text-sm font-semibold">{item.title}</h3>
                              <time className="text-xs text-slate" dateTime={item.at}>{dateTime(item.at)}</time>
                            </div>
                            {item.detail && <p className="mt-1 break-words text-xs text-slate">{item.detail}</p>}
                            {item.body && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{item.body}</p>}
                            {item.error && <p className="mt-2 whitespace-pre-wrap break-words text-xs text-crimson">{item.error}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <section aria-label="Attachments" className="mt-7 border-t border-platinum pt-5">
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold"><MailIcon name="attachment" className="h-4 w-4" /> Attachments</h2>
                  {readingAttachments.length === 0 ? (
                    <p className="mt-3 rounded-lg bg-canvas px-4 py-3 text-sm text-slate">No attachments are available for this conversation.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-platinum rounded-xl border border-platinum">
                      {readingAttachments.map((file) => {
                        const relatedMessage = communications.find((item) => item.id === file.communication_id);
                        return (
                          <li key={file.id} className="flex min-w-0 items-center gap-3 p-3 sm:p-4">
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-canvas text-[9px] font-bold uppercase text-slate">
                              {file.mime_type.split("/")[1]?.replace("jpeg", "jpg") || "file"}
                            </span>
                            <div className="min-w-0 flex-1">
                              <a href={`/api/ceo/mail/attachments/${file.id}`} target="_blank" rel="noreferrer" className="block truncate text-sm font-semibold hover:text-crimson hover:underline">{file.filename}</a>
                              <p className="mt-1 text-xs text-slate">
                                {Math.max(1, Math.round(file.byte_size / 1024))} KB
                                {relatedMessage?.subject ? ` · ${relatedMessage.subject}` : ""}
                              </p>
                            </div>
                            <a href={`/api/ceo/mail/attachments/${file.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${file.filename}`} className="shrink-0 rounded-lg border border-platinum px-3 py-2 text-xs font-semibold hover:bg-canvas">Open</a>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <div className="mt-7 flex flex-wrap items-start gap-2 border-t border-platinum pt-5">
                  <Link href={composerActionHref("reply")} className="flex items-center gap-2 rounded-lg bg-crimson px-5 py-2.5 text-xs font-semibold text-white hover:bg-crimson-dark"><MailIcon name="reply" className="h-4 w-4" /> Reply</Link>
                  <Link href={composerActionHref("replyAll")} className="flex items-center gap-2 rounded-lg border border-[#dfe2e7] px-4 py-2.5 text-xs font-semibold hover:bg-canvas"><MailIcon name="replyAll" className="h-4 w-4" /> Reply All</Link>
                  <Link href={composerActionHref("forward")} className="flex items-center gap-2 rounded-lg border border-[#dfe2e7] px-4 py-2.5 text-xs font-semibold hover:bg-canvas"><MailIcon name="forward" className="h-4 w-4" /> Forward</Link>
                  <button type="button" disabled title="Additional actions are not available yet" className="flex items-center gap-2 rounded-lg border border-[#dfe2e7] px-4 py-2.5 text-xs font-semibold text-charcoal/50">More <MailIcon name="arrow" className="h-4 w-4" /></button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
    {showComposer && (
      <MailComposer
        key={`${selectedDraft?.id ?? "new"}:${composeMode}:${officeAttachment?.id ?? ""}:${composeMode === "compose" ? "" : selectedEntry?.conversation.id ?? ""}`}
        draft={selectedDraft}
        attachments={draftAttachments}
        attachmentSources={attachmentSources}
        initialRecordSources={officeAttachment ? [officeAttachment] : []}
        enquiryId={selectedDraft
          ? selectedDraft.enquiry_id
          : composeMode === "compose" ? null : composerEnquiry?.enquiry.id ?? null}
        conversationId={selectedDraft
          ? selectedDraft.mail_conversation_id
          : composeMode === "compose" ? null : selectedEntry?.conversation.id ?? null}
        customerName={selectedDraft
          ? selectedDraft.customer_id ? customerMap.get(selectedDraft.customer_id)?.name ?? null : null
          : composeMode === "compose" ? null : composerEnquiry?.customer.name ?? selectedEntry?.customer?.name ?? null}
        customerEmail={selectedDraft
          ? selectedDraft.to_emails[0] ?? null
          : officeRecipient
            ?? (composeMode === "reply" || composeMode === "replyAll" ? replyRecipients.to[0] ?? null : null)}
        defaultSubject={selectedDraft ? selectedDraft.subject : officeSubject || (composeMode === "compose" ? "" : subjectForCompose)}
        defaultTo={officeRecipient ? [officeRecipient] : composeMode === "reply" || composeMode === "replyAll" ? replyRecipients.to : []}
        defaultCc={composeMode === "replyAll" ? replyRecipients.cc : []}
        defaultBcc={composeMode === "replyAll" ? replyRecipients.bcc : []}
        initialHtmlBody={initialQuoteHtml}
        initialTextBody={initialQuoteText}
        inReplyTo={selectedDraft
          ? selectedDraft.in_reply_to
          : composeMode === "reply" || composeMode === "replyAll" ? composeTarget?.message_id ?? null : null}
        referencesHeader={selectedDraft
          ? selectedDraft.references_header
          : composeMode === "reply" || composeMode === "replyAll"
            ? [composeTarget?.references_header, composeTarget?.message_id].filter(Boolean).join(" ").slice(0, 8000)
            : null}
        mode={composeMode}
        returnHref={selectedDraft ? mailHref("all", query, undefined, "drafts") : params.conversation && selectedEntry ? mailHref(category, query, undefined, folder, selectedEntry.conversation.id) : params.enquiry && selected ? mailHref(category, query, selected.enquiry.id) : mailHref(category, query, undefined, folder)}
      />
    )}
    </>
  );
}
