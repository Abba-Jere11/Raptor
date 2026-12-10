import { ENQUIRY_STATUS_LABEL } from "@/lib/quotes";
import type { CustomerCommunication, EnquiryEvent, NotificationLogEntry } from "@/lib/db/types";

type TimelineCommunication = Pick<
  CustomerCommunication,
  "id" | "direction" | "status" | "subject" | "from_email" | "to_email" | "to_emails" | "sent_at" | "created_at" | "provider_id" | "text_body" | "error"
>;
type TimelineNotification = Pick<
  NotificationLogEntry,
  "id" | "at" | "subject" | "status" | "to_email" | "provider_id"
>;
type TimelineEnquiryEvent = Pick<
  EnquiryEvent,
  "id" | "at" | "kind" | "from_status" | "to_status" | "note"
>;

export type MailTimelineEntry = {
  id: string;
  at: string;
  kind: "communication" | "notification" | "enquiry_event";
  title: string;
  detail: string | null;
  body: string | null;
  error: string | null;
};

export function buildMailTimeline({
  communications,
  notifications,
  enquiryEvents,
  omitCommunicationId,
}: {
  communications: TimelineCommunication[];
  notifications: TimelineNotification[];
  enquiryEvents: TimelineEnquiryEvent[];
  omitCommunicationId?: string;
}): MailTimelineEntry[] {
  const communicationProviderIds = new Set(
    communications.map((message) => message.provider_id).filter((id): id is string => Boolean(id)),
  );

  return [
    ...communications
      .filter((message) => message.id !== omitCommunicationId)
      .map((message): MailTimelineEntry => ({
        id: `communication:${message.id}`,
        at: message.sent_at ?? message.created_at,
        kind: "communication",
        title: message.subject || (message.direction === "inbound" ? "Email received" : "Email sent"),
        detail: `${message.direction === "inbound" ? "Received" : "Sent"} ${message.direction === "inbound" ? `from ${message.from_email || "customer"}` : `to ${message.to_emails.join(", ") || message.to_email}`} · ${message.status}`,
        body: message.text_body,
        error: message.error,
      })),
    ...notifications
      .filter((notification) => !notification.provider_id || !communicationProviderIds.has(notification.provider_id))
      .map((notification): MailTimelineEntry => ({
        id: `notification:${notification.id}`,
        at: notification.at,
        kind: "notification",
        title: notification.subject || "Automated email",
        detail: `To ${notification.to_email} · ${notification.status}`,
        body: null,
        error: null,
      })),
    ...enquiryEvents.map((event): MailTimelineEntry => {
      const statusChange = event.from_status && event.to_status
        ? `${ENQUIRY_STATUS_LABEL[event.from_status]} → ${ENQUIRY_STATUS_LABEL[event.to_status]}`
        : event.to_status ? ENQUIRY_STATUS_LABEL[event.to_status] : null;
      const labels = {
        received: "Enquiry received",
        status: "Status updated",
        assigned: "Assignment updated",
        note: "Internal note",
        quote: "Quotation activity",
      } as const;
      return {
        id: `enquiry:${event.id}`,
        at: event.at,
        kind: "enquiry_event",
        title: labels[event.kind],
        detail: event.kind === "status" ? statusChange : event.kind === "received" ? statusChange : null,
        body: event.note,
        error: null,
      };
    }),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
