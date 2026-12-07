import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MailComposer } from "@/app/ceo/emails/MailComposer";
import { MailConversationActions, MailStarButton } from "@/app/ceo/emails/MailConversationActions";
import type { MailAttachmentSource } from "@/app/ceo/emails/actions";
import { ReplyForm } from "@/app/ceo/enquiries/ReplyForm";
import { requireStaff } from "@/lib/auth";
import type { Customer, CustomerCommunication, Enquiry, MailAttachment, MailConversation, MailConversationState, MailDraft, NotificationLogEntry, Quote, SourcingDetails, Vehicle } from "@/lib/db/types";
import { ENQUIRY_CATEGORY_LABEL, enquiryCategory, isEnquiryCategory, SOURCING_FIELDS, type EnquiryCategory } from "@/lib/enquiries";
import { customerEmailFooter } from "@/lib/email/send";
import { env } from "@/lib/env";
import { formatMoney } from "@/lib/format";
import { BRAND_LOGOS } from "@/lib/brand";
import type { MailEnquiry } from "@/lib/mail-enquiries";
import { isMailFolder, type MailFolder } from "@/lib/mail";
import { loadVehicleEmailImages } from "@/lib/media/cover";
import { STATUS_LABEL } from "@/lib/permissions";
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
  searchParams: Promise<{ category?: string; q?: string; enquiry?: string; conversation?: string; folder?: string; draft?: string; compose?: string }>;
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
  const showComposer = params.compose === "1" || folder === "drafts" || Boolean(selectedDraft);
  const visibleDrafts = folder === "drafts"
    ? drafts.filter((draft) => !query || [draft.subject, draft.text_body, ...draft.to_emails, ...draft.cc_emails].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase()))
    : [];
  const composerEnquiry = params.enquiry || params.conversation ? selected : null;

  let communications: CustomerCommunication[] = [];
  let notifications: NotificationLogEntry[] = [];
  let linkedQuotes: Pick<Quote, "id" | "number" | "status" | "revision">[] = [];
  let footer = "";
  let replyVehicle: Vehicle | null = null;
  let replyImages: Awaited<ReturnType<typeof loadVehicleEmailImages>> = { primary: null, additional: [] };
  let readingAttachments: MailAttachment[] = [];
  let draftAttachments: MailAttachment[] = [];
  let attachmentSources: MailAttachmentSource[] = [];
  if (selected && selectedEntry) {
    const [communicationResult, notificationResult, quotesResult, emailFooter] = await Promise.all([
      admin.from("customer_communications").select("*").eq("mail_conversation_id", selectedEntry.conversation.id).order("created_at", { ascending: true }),
      supabase.from("notification_log").select("*").eq("enquiry_id", selected.enquiry.id).eq("audience", "customer").eq("is_test", false).order("at", { ascending: true }),
      supabase.from("quotes").select("id,number,status,revision").eq("enquiry_id", selected.enquiry.id).order("created_at", { ascending: false }),
      customerEmailFooter(),
    ]);
    if (communicationResult.error) throw new Error(`Could not load communication history: ${communicationResult.error.message}`);
    if (notificationResult.error) throw new Error(`Could not load email notifications: ${notificationResult.error.message}`);
    if (quotesResult.error) throw new Error(`Could not load enquiry quotations: ${quotesResult.error.message}`);
    communications = communicationResult.data;
    notifications = notificationResult.data;
    linkedQuotes = quotesResult.data;
    footer = emailFooter;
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
  const selectedSender = selectedEntry?.customer?.name
    || selectedEntry?.latest?.from_email
    || selectedEntry?.latest?.to_emails.join(", ")
    || selectedEntry?.latest?.to_email
    || "External contact";
  const selectedMessage = selected?.enquiry.message || selectedEntry?.latest?.text_body || "No message content is available.";
  return (
    <>
    <main className="min-h-screen bg-white font-sans text-charcoal lg:flex lg:h-dvh lg:min-h-0 lg:overflow-hidden">
      <aside aria-label="Mail sidebar" className="flex min-w-0 flex-col bg-[#1d2023] text-white lg:h-full lg:w-[17.5vw] lg:min-w-[238px] lg:max-w-[320px] lg:shrink-0">
        <div className="shrink-0 px-5 pb-5 pt-4">
          <Link href={routes.ceo.home} className="block" aria-label="Raptors CEO dashboard">
            <Image src={BRAND_LOGOS.onDark} alt="Raptors Auto Group" width={180} height={58} className="mx-auto h-14 w-44 object-contain" priority />
          </Link>
          <Link href={mailHref(category, query, composerEnquiry?.enquiry.id, folder, undefined, undefined, true)} className="mt-6 flex h-[58px] w-full items-center justify-center gap-3 rounded-lg bg-crimson text-sm font-semibold text-white hover:bg-crimson-dark">
            <MailIcon name="compose" className="h-4 w-4" /> Compose
          </Link>
        </div>
        <nav aria-label="Mail categories" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto pb-5 pt-2">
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
        <div aria-hidden="true" className="relative hidden h-[72px] shrink-0 overflow-hidden bg-[#1d2023] lg:block">
          <Image src="/home/cc.jpg" alt="" fill sizes="(min-width: 1024px) 17.5vw, 320px" loading="eager" className="object-cover object-[65%_50%] opacity-55" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1d2023]/45 via-[#1d2023]/20 to-[#1d2023]/90" />
        </div>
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
              <div className="px-5 pb-8 pt-5 sm:px-7">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5e7eb] pb-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="font-display text-xl font-bold">{selectedSubject}</h1>
                    <span className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${selected ? "border-crimson/40 bg-crimson/5 text-crimson" : "border-[#dfe2e7] bg-[#f1f2f5] text-charcoal"}`}>
                      {selected ? `Website – ${ENQUIRY_CATEGORY_LABEL[enquiryCategory(selected.enquiry)]}` : "External"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {selectedEntry && <MailConversationActions
                      conversationId={selectedEntry.conversation.id}
                      isRead={Boolean(selectedEntry.state?.is_read)}
                      isStarred={Boolean(selectedEntry.state?.is_starred)}
                      snoozed={Boolean(selectedEntry.state?.snoozed_until && Date.parse(selectedEntry.state.snoozed_until) > now)}
                      archived={Boolean(selectedEntry.state?.archived_at)}
                      trashed={Boolean(selectedEntry.state?.trashed_at)}
                      spam={Boolean(selectedEntry.state?.spam_at)}
                    />}
                    {selected && <Link href={routes.ceo.enquiry(selected.enquiry.id)} className="rounded-md border border-[#dfe2e7] px-2 py-1.5 text-xs font-semibold hover:bg-canvas">Manage enquiry</Link>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 py-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#ad222d] text-sm font-semibold text-white">
                    {selectedSender.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm"><span className="font-bold">{selectedSender}</span>
                      {selectedEntry.customer?.email && <span className="text-xs text-slate"> &lt;{selectedEntry.customer.email}&gt;</span>}
                    </p>
                    <p className="mt-1 text-xs text-slate">{selected
                      ? `via ${selected.enquiry.source_path?.startsWith("/contact") ? "Contact" : enquiryCategory(selected.enquiry) === "general" ? "General Enquiry" : "Raptors Website"}`
                      : `To ${selectedEntry.latest?.to_emails.join(", ") || selectedEntry.latest?.to_email || "—"}`}
                    </p>
                  </div>
                  <time className="text-xs text-slate" dateTime={selectedEntry.latest?.sent_at ?? selectedEntry.latest?.created_at ?? selectedEntry.conversation.created_at}>
                    {dateTime(selectedEntry.latest?.sent_at ?? selectedEntry.latest?.created_at ?? selectedEntry.conversation.created_at)}
                  </time>
                </div>
                {selected ? (
                  <div className="grid gap-4 rounded-xl bg-[#f1f2f5] p-4 text-xs leading-6 sm:grid-cols-[auto_1fr_1fr]">
                    <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#e6e8ed]"><MailIcon name="car" className="h-6 w-6" /></div>
                    <div><h2 className="mb-1 text-xs font-bold">Customer Information</h2>
                      <p>Name: &nbsp; {selected.customer.name}</p><p className="break-all">Email: &nbsp; {selected.customer.email}</p>
                      {selected.customer.whatsapp && <p>Phone: &nbsp; {selected.customer.whatsapp}</p>}
                    </div>
                    <div className="sm:border-l sm:border-[#d5d9df] sm:pl-5"><h2 className="mb-1 text-xs font-bold">Enquiry Type</h2>
                      <p>{ENQUIRY_CATEGORY_LABEL[enquiryCategory(selected.enquiry)]}</p>
                      <p><span className="font-semibold">Reference:</span> {selected.enquiry.reference}</p>
                      <p><span className="font-semibold">Status:</span> {ENQUIRY_STATUS_LABEL[selected.enquiry.status]}</p>
                      <p><span className="font-semibold">Source:</span> {selected.enquiry.source_path?.startsWith("/contact") ? "Contact" : enquiryCategory(selected.enquiry) === "general" ? "General Enquiry" : "Raptors Website"}</p>
                      {(selected.vehicle || selected.enquiry.vehicle_snapshot) && <p><span className="font-semibold">Vehicle:</span> {selected.vehicle ? vehicleTitle(selected.vehicle) : selected.enquiry.vehicle_snapshot}</p>}
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 rounded-xl bg-[#f1f2f5] p-4 text-xs leading-6 sm:grid-cols-2">
                    <div><h2 className="mb-1 text-xs font-bold">Contact</h2>
                      <p>{selectedEntry.customer?.name || "External recipient"}</p>
                      <p className="break-all">{selectedEntry.customer?.email || selectedEntry.latest?.to_emails.join(", ") || selectedEntry.latest?.to_email || "—"}</p>
                      {selectedEntry.customer?.whatsapp && <p>Phone: {selectedEntry.customer.whatsapp}</p>}
                    </div>
                    <div className="sm:border-l sm:border-[#d5d9df] sm:pl-5"><h2 className="mb-1 text-xs font-bold">Message</h2>
                      <p>Direction: {selectedEntry.latest?.direction || "outbound"}</p>
                      <p>Status: {selectedEntry.latest?.status || "—"}</p>
                      <p>Source: External</p>
                    </div>
                  </div>
                )}
                {selected && enquiryCategory(selected.enquiry) === "quote" && (
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-semibold">Quotation workflow</span>
                    {linkedQuotes.length > 0
                      ? linkedQuotes.map((quote) => <Link key={quote.id} href={routes.ceo.quote(quote.id)} className="rounded-md border border-[#dfe2e7] px-3 py-1.5 font-semibold hover:bg-canvas">{quote.number || `Draft v${quote.revision}`} · {quote.status}</Link>)
                      : <Link href={routes.ceo.enquiry(selected.enquiry.id)} className="rounded-md border border-[#dfe2e7] px-3 py-1.5 font-semibold hover:bg-canvas">Open enquiry to prepare quotation</Link>}
                  </div>
                )}
                {selected && selected.sourcing && SOURCING_FIELDS.some(([key]) => selected.sourcing?.[key]) && (
                  <div className="mt-5 text-sm"><h2 className="font-semibold">Vehicle requirements</h2>
                    <p className="mt-2 leading-6 text-slate">{SOURCING_FIELDS.filter(([key]) => selected.sourcing?.[key]).map(([key, label]) => `${label}: ${selected.sourcing?.[key]}`).join(" · ")}</p>
                  </div>
                )}
                <div className="border-b border-[#e5e7eb] py-5">
                  <p className="whitespace-pre-wrap text-sm leading-7">{selectedMessage}</p>
                </div>
                <div className="border-b border-[#e5e7eb] py-5">
                  <h2 className="text-xs font-bold">Communication history</h2>
                  {communications.length === 0 && notifications.length === 0 && <p className="mt-3 text-xs text-slate">No message history is recorded for this conversation.</p>}
                  {communications.map((item) => (
                    <div key={item.id} className="mt-4 rounded-lg bg-canvas p-4 text-sm">
                      <p className="font-semibold">{item.subject || "(no subject)"} <span className="font-normal text-slate">· {item.direction} · {item.status}</span></p>
                      <p className="mt-1 text-xs text-slate">{item.direction === "inbound" ? `From ${item.from_email || "external sender"}` : `To ${item.to_emails.join(", ") || item.to_email}`} · {dateTime(item.sent_at ?? item.created_at)}</p>
                      <p className="mt-3 whitespace-pre-wrap leading-6">{item.text_body}</p>
                      {item.error && <p className="mt-2 text-crimson">{item.error}</p>}
                      {readingAttachments.filter((file) => file.communication_id === item.id).map((file) => (
                        <a key={file.id} href={`/api/ceo/mail/attachments/${file.id}`} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#dfe2e7] bg-white px-3 py-2 text-xs font-medium hover:bg-canvas">
                          <MailIcon name="attachment" className="h-4 w-4" /> {file.filename} · {Math.max(1, Math.round(file.byte_size / 1024))} KB
                        </a>
                      ))}
                    </div>
                  ))}
                  {notifications.filter((item) => !communications.some((message) => message.provider_id && message.provider_id === item.provider_id)).map((item) => (
                    <p key={item.id} className="mt-3 text-xs text-slate">{item.subject} · {item.status} · {dateTime(item.at)}</p>
                  ))}
                </div>
                <div className="border-b border-[#e5e7eb] py-4">
                  <h2 className="flex items-center gap-2 text-xs font-bold"><MailIcon name="attachment" className="h-4 w-4" /> Attachments</h2>
                  {readingAttachments.length === 0 && <p className="mt-2 text-xs text-slate">{selected ? "No attachments were submitted with this website enquiry." : "No files are attached to this message."}</p>}
                </div>
                <div className="mt-4 flex flex-wrap items-start gap-2">
                  {selected && <details className="open:basis-full">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg bg-crimson px-5 py-2.5 text-xs font-semibold text-white [&::-webkit-details-marker]:hidden"><MailIcon name="reply" className="h-4 w-4" /> Reply</summary>
                    <div className="mt-5 rounded-xl border border-platinum p-4">
                      <ReplyForm key={selected.enquiry.id} id={selected.enquiry.id} recipient={selected.customer.email}
                        defaultSubject={`Re: ${selected.enquiry.subject || selected.enquiry.reference}`}
                        siteUrl={env.siteUrl} customerName={selected.customer.name}
                        vehicleTitle={replyVehicle ? vehicleTitle(replyVehicle) : null}
                        vehicleReference={replyVehicle?.stock_number ?? null}
                        vehiclePrice={replyVehicle ? formatMoney({ cents: replyVehicle.price_cents, currency: "USD" }, { cents: replyVehicle.price_cents % 100 !== 0 }) : null}
                        vehicleStatus={replyVehicle ? STATUS_LABEL[replyVehicle.status] ?? replyVehicle.status : null}
                        vehicleImageUrl={replyImages.primary?.url ?? null}
                        vehicleGalleryImages={replyImages.additional}
                        vehicleUrl={replyVehicle ? `${env.siteUrl.replace(/\/$/, "")}${routes.vehicle(replyVehicle.slug)}` : null}
                        footer={footer} />
                    </div>
                  </details>}
                  <button type="button" disabled title="Reply all is not available yet" className="flex items-center gap-2 rounded-lg border border-[#dfe2e7] px-4 py-2.5 text-xs font-semibold text-charcoal/50"><MailIcon name="replyAll" className="h-4 w-4" /> Reply All</button>
                  <button type="button" disabled title="Forwarding is not available yet" className="flex items-center gap-2 rounded-lg border border-[#dfe2e7] px-4 py-2.5 text-xs font-semibold text-charcoal/50"><MailIcon name="forward" className="h-4 w-4" /> Forward</button>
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
        draft={selectedDraft}
        attachments={draftAttachments}
        attachmentSources={attachmentSources}
        enquiryId={selectedDraft?.enquiry_id ?? composerEnquiry?.enquiry.id ?? null}
        customerName={selectedDraft?.customer_id ? customerMap.get(selectedDraft.customer_id)?.name ?? null : selected?.customer.name ?? null}
        customerEmail={selectedDraft?.to_emails[0] ?? (composerEnquiry?.customer.email ?? null)}
        defaultSubject={selectedDraft?.subject || (composerEnquiry ? `Re: ${composerEnquiry.enquiry.subject || composerEnquiry.enquiry.reference}` : "")}
        returnHref={selectedDraft ? mailHref("all", query, undefined, "drafts") : params.conversation && selectedEntry ? mailHref(category, query, undefined, folder, selectedEntry.conversation.id) : params.enquiry && selected ? mailHref(category, query, selected.enquiry.id) : mailHref(category, query, undefined, folder)}
      />
    )}
    </>
  );
}
