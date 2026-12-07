import type { ContactPreference, Enquiry, EnquiryKind, SourcingDetails } from "@/lib/db/types";
import { isContactNumber, isEmailAddress } from "@/lib/validation";

export type EnquiryInput = {
  kind: EnquiryKind;
  name: string;
  email: string;
  whatsapp: string | null;
  preferred: ContactPreference;
  vehicleId: string | null;
  destinationId: string | null;
  destinationOther: string | null;
  message: string | null;
  subject: string | null;
  sourcePath: string | null;
  sourcingDetails: SourcingDetails | null;
};

export type EnquiryCategory = "general" | "vehicle" | "sourcing" | "quote";

export const ENQUIRY_CATEGORY_LABEL: Record<EnquiryCategory, string> = {
  general: "General Enquiries",
  vehicle: "Vehicle Enquiries",
  sourcing: "Vehicle Sourcing Requests",
  quote: "Quote Requests",
};

export function isEnquiryCategory(value: string | undefined): value is EnquiryCategory {
  return value !== undefined && Object.prototype.hasOwnProperty.call(ENQUIRY_CATEGORY_LABEL, value);
}

export function enquiryCategory(enquiry: Pick<Enquiry, "kind" | "subject" | "source_path" | "vehicle_id">): EnquiryCategory {
  if (enquiry.kind === "quote_request") return "quote";
  if (enquiry.kind === "information") return "vehicle";
  if (enquiry.source_path === "/contact") return "general";
  if (enquiry.subject === "Vehicle sourcing request") return "sourcing";
  return enquiry.vehicle_id ? "vehicle" : "general";
}

export function enquiryMatchesCategory(
  enquiry: Pick<Enquiry, "kind" | "subject" | "source_path" | "vehicle_id">,
  category: EnquiryCategory,
): boolean {
  return enquiryCategory(enquiry) === category;
}

/** Hidden field a person never sees. Bots that fill every input fill this one too. */
export const HONEYPOT_FIELD = "company_website";
export const STARTED_FIELD = "form_started";
export const MIN_FILL_MS = 2500;
const MAX_FILL_MS = 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SOURCING_FIELDS: ReadonlyArray<readonly [keyof SourcingDetails, string]> = [
  ["make", "Make"],
  ["model", "Model"],
  ["variant", "Variant or trim"],
  ["year_preference", "Year or range"],
  ["budget", "Budget and currency"],
  ["budget_max", "Maximum budget"],
  ["budget_currency", "Budget currency"],
  ["condition", "Condition"],
  ["body_style", "Body style"],
  ["mileage", "Mileage preference"],
  ["color", "Color preference"],
  ["destination", "Destination"],
  ["destination_country", "Destination country"],
  ["destination_port", "Destination port"],
  ["timeframe", "Preferred timeframe"],
];

/** Returns a reason when the submission looks automated; null when it looks like a person. */
export function botReason(form: FormData, nowMs: number): string | null {
  const started = Number(form.get(STARTED_FIELD));
  if (!Number.isFinite(started) || started <= 0) return "no-start";
  const elapsed = nowMs - started;
  if (elapsed < MIN_FILL_MS) return "too-fast";
  if (elapsed > MAX_FILL_MS) return "stale";
  return null;
}

function text(form: FormData, key: string): string | null {
  const value = String(form.get(key) ?? "").trim();
  if (!value) return null;
  return value;
}

function originalText(form: FormData, key: string): string | null {
  const value = String(form.get(key) ?? "");
  return value.trim() ? value : null;
}

function sourcingDetails(form: FormData): SourcingDetails {
  return {
    make: originalText(form, "sourcing_make"),
    model: originalText(form, "sourcing_model"),
    make_reference_id: text(form, "sourcing_make_id"),
    model_reference_id: text(form, "sourcing_model_id"),
    variant: text(form, "sourcing_variant"),
    year_preference: text(form, "sourcing_year"),
    budget: text(form, "sourcing_budget"),
    budget_max: text(form, "sourcing_budget_max"),
    budget_currency: text(form, "sourcing_budget_currency")?.toUpperCase() ?? null,
    condition: text(form, "sourcing_condition"),
    body_style: text(form, "sourcing_body_style"),
    mileage: text(form, "sourcing_mileage"),
    color: text(form, "sourcing_color"),
    destination: text(form, "sourcing_destination"),
    destination_country: form.get("sourcing_country_id") === "other"
      ? originalText(form, "sourcing_country") : text(form, "sourcing_country"),
    destination_port: form.get("sourcing_port_id") === "other"
      ? originalText(form, "sourcing_port") : text(form, "sourcing_port"),
    destination_country_id: text(form, "sourcing_country_id") === "other" ? null : text(form, "sourcing_country_id"),
    destination_port_id: text(form, "sourcing_port_id") === "other" ? null : text(form, "sourcing_port_id"),
    timeframe: text(form, "sourcing_timeframe"),
  };
}

export function parseEnquiry(form: FormData): { data: EnquiryInput } | { error: string; field?: string } {
  const limits: ReadonlyArray<readonly [string, number]> = [
    ["name", 120], ["email", 254], ["whatsapp", 40], ["vehicle_id", 36], ["destination_id", 36],
    ["destination_other", 120], ["destination_country", 120], ["subject", 200], ["message", 2000], ["source_path", 300],
    ["sourcing_make", 120], ["sourcing_model", 120], ["sourcing_variant", 80], ["sourcing_year", 40],
    ["sourcing_make_id", 36], ["sourcing_model_id", 36],
    ["sourcing_budget", 60], ["sourcing_budget_max", 30], ["sourcing_budget_currency", 3],
    ["sourcing_condition", 120], ["sourcing_body_style", 120], ["sourcing_mileage", 60],
    ["sourcing_color", 100], ["sourcing_destination", 120], ["sourcing_country", 120], ["sourcing_port", 120],
    ["sourcing_country_id", 36], ["sourcing_port_id", 36], ["sourcing_timeframe", 60],
  ];
  for (const [field, max] of limits) {
    if (String(form.get(field) ?? "").length > max) return { error: `Keep this field within ${max} characters.`, field };
  }
  const kindRaw = String(form.get("kind") ?? "");
  const kind: EnquiryKind | null = kindRaw === "quote_request" || kindRaw === "enquiry" || kindRaw === "information" ? kindRaw : null;
  if (!kind) return { error: "Something went wrong with this form. Reload the page and try again." };

  const name = text(form, "name");
  if (!name || name.length < 2) return { error: "Enter your name.", field: "name" };
  const email = text(form, "email")?.toLowerCase() ?? null;
  if (!email || !isEmailAddress(email)) return { error: "Enter an email address we can reply to.", field: "email" };
  const whatsapp = text(form, "whatsapp");
  if (whatsapp && !isContactNumber(whatsapp)) return { error: "Enter a valid phone or WhatsApp number with its country code.", field: "whatsapp" };

  const preferredRaw = String(form.get("preferred") ?? "email");
  if (preferredRaw !== "email" && preferredRaw !== "whatsapp" && preferredRaw !== "phone") return { error: "Choose how we should contact you.", field: "preferred" };
  const preferred: ContactPreference = preferredRaw;
  if (preferred !== "email" && !whatsapp) return { error: "Add a WhatsApp or phone number, or choose email.", field: "whatsapp" };

  const vehicleId = text(form, "vehicle_id");
  if (vehicleId && !UUID.test(vehicleId)) return { error: "Something went wrong with this form. Reload the page and try again." };
  if ((kind === "quote_request" || kind === "information") && !vehicleId) return { error: "Something went wrong with this form. Reload the page and try again." };

  const destinationRaw = text(form, "destination_id");
  const destinationId = destinationRaw && UUID.test(destinationRaw) ? destinationRaw : null;
  const manualDestination = destinationId ? null : text(form, "destination_other");
  const destinationCountry = text(form, "destination_country");
  const destinationOther = manualDestination && destinationRaw === "other" && destinationCountry && destinationCountry !== "other" &&
    !manualDestination.toLowerCase().endsWith(destinationCountry.toLowerCase())
    ? `${manualDestination}, ${destinationCountry}` : manualDestination;
  if (destinationOther && destinationOther.length > 120) {
    return { error: "Keep the country and port within 120 characters.", field: "destination" };
  }
  if (kind === "quote_request" && !destinationId && !destinationOther) {
    return { error: "Tell us the country and port the vehicle is going to.", field: "destination" };
  }

  const subject = text(form, "subject");
  if (kind === "enquiry" && !subject) return { error: "Enter a subject.", field: "subject" };

  const rawMessage = String(form.get("message") ?? "");
  const message = rawMessage.trim() ? rawMessage : null;
  const sourcing = kind === "enquiry" && subject === "Vehicle sourcing request" &&
    (form.get("sourcing_request") === "1" || text(form, "source_path") === "/#enquiry") ? sourcingDetails(form) : null;
  if (sourcing) {
    if ((sourcing.make_reference_id && !UUID.test(sourcing.make_reference_id)) ||
      (sourcing.model_reference_id && (!sourcing.make_reference_id || !UUID.test(sourcing.model_reference_id)))) {
      return { error: "Choose a valid make and model.", field: "sourcing_make" };
    }
    if (Boolean(sourcing.budget_max) !== Boolean(sourcing.budget_currency) ||
      (sourcing.budget_max && !/^\d+(\.\d+)?$/.test(sourcing.budget_max)) ||
      (sourcing.budget_currency && !/^[A-Z]{3}$/.test(sourcing.budget_currency))) {
      return { error: "Enter a maximum budget and a three-letter currency code.", field: "sourcing_budget_max" };
    }
    if ((form.get("sourcing_country_id") === "other" && !sourcing.destination_country) ||
      (form.get("sourcing_port_id") === "other" && !sourcing.destination_port) ||
      (sourcing.destination_port && !sourcing.destination_country) ||
      (sourcing.destination_country_id && !UUID.test(sourcing.destination_country_id)) ||
      (sourcing.destination_port_id && (!sourcing.destination_country_id || !UUID.test(sourcing.destination_port_id)))) {
      return { error: "Choose a destination country before a port.", field: "sourcing_country_id" };
    }
  }
  if (kind === "enquiry" && !message && !(sourcing && Object.values(sourcing).some(Boolean))) {
    return {
      error: sourcing
        ? "Add a few vehicle requirements or a message."
        : "Tell us how we can help.",
      field: "message",
    };
  }

  const sourcePath = text(form, "source_path");
  return {
    data: {
      kind,
      name,
      email,
      whatsapp,
      preferred,
      vehicleId,
      destinationId,
      destinationOther,
      message,
      subject,
      sourcePath: sourcePath && sourcePath.startsWith("/") ? sourcePath : null,
      sourcingDetails: sourcing,
    },
  };
}

/** Rate-limit key: a salted hash of the client address, so the address itself is never stored. */
export async function rateKey(ip: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return `ip:${Buffer.from(digest).toString("hex").slice(0, 40)}`;
}
