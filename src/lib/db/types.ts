export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type StaffRole = "ceo" | "administrator" | "sales" | "finance";
export type StaffStatus = "active" | "deactivated";
export type FormReferenceCategory = "make" | "model" | "body" | "fuel" | "transmission" | "drivetrain" | "condition" | "country" | "port" | "shipping_method";
export type AuthorisationStatus = "pending" | "consumed" | "revoked";
export type VehicleStatus = "draft" | "submitted" | "approved" | "available" | "reserved" | "sold" | "withdrawn";
export type TitleStatus = "clean" | "rebuilt" | "pending";
export type CostKind = "purchase" | "platform_fees" | "transport" | "repair" | "other";
export type ApprovalType =
  | "vehicle_publication"
  | "vehicle_change"
  | "featured_selection"
  | "delivery_entry"
  | "quote_discount"
  | "refund"
  | "write_off"
  | "status_override";
export type OrderStatus =
  | "awaiting_deposit"
  | "deposit_received"
  | "paid_in_full"
  | "preparing_documents"
  | "export_in_progress"
  | "shipped"
  | "arrived"
  | "closed"
  | "cancelled";
export type InvoiceDocStatus = "draft" | "previewed" | "sent";
export type PaymentKind = "deposit" | "part_payment" | "balance" | "refund" | "write_off";
export type ReservationStatus = "active" | "released";
export type OrderOverrideStep = "buy_vehicle" | "book_shipping" | "release_documents";
export type EnquiryKind = "quote_request" | "enquiry" | "information";
export type EnquiryStatus = "new" | "contacted" | "quoted" | "negotiating" | "won" | "lost" | "spam";
export type ContactPreference = "email" | "whatsapp" | "phone";
export type DestinationStatus = "open" | "confirm_each_time" | "not_served";
export type ShipmentStage = "preparing_documents" | "at_port" | "loaded" | "at_sea" | "arrived" | "released";
export type ShipmentDocumentKind = "booking" | "bill_of_lading" | "export_filing" | "other";
export type DeadlineFlag = "none" | "ok" | "soon" | "missed";
export type QuoteStatus = "draft" | "previewed" | "sent" | "accepted" | "declined" | "expired" | "superseded";
export type QuoteLineKind =
  | "vehicle"
  | "raptors_fee"
  | "inland_transport"
  | "export_documents"
  | "ocean_freight"
  | "insurance"
  | "other"
  | "discount";
export type AcceptanceMethod = "email" | "whatsapp" | "phone" | "in_person";
export type TemplateStatus = "draft" | "approved";
export type TemplateAudience = "customer" | "staff";
export type NotificationStatus = "sent" | "failed" | "held";
export type CustomerCommunicationKind = "manual_reply" | "acknowledgement" | "quotation" | "order" | "payment" | "invoice" | "receipt" | "other";
export type CustomerCommunicationStatus = "pending" | "sent" | "failed";
export type PublicSubmissionStatus = "new" | "contacted" | "closed" | "spam";
export type DashboardNotificationSource = "approval" | "enquiry" | "vehicle_request" | "quote" | "order" | "shipment";
export type ContentStatus = "draft" | "published";
export type ProposalStatus = "pending" | "approved" | "declined" | "withdrawn";
export type ApprovalStatus = "pending" | "approved" | "declined" | "cancelled";
export type MediaKind = "photo" | "spin" | "document" | "video";
export type MediaStatus = "pending" | "processing" | "ready" | "failed";
export type DocumentKind = "history" | "inspection" | "title" | "other";
export type MediaVisibility = "public" | "internal";
export type VideoProvider = "link" | "mux";

export type StaffUser = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  status: StaffStatus;
  authorisation_id: string | null;
  created_at: string;
  updated_at: string;
};

export type FormReferenceValue = {
  id: string;
  category: FormReferenceCategory;
  name: string;
  parent_id: string | null;
  parent_category: FormReferenceCategory | null;
  active: boolean;
  source_key: string | null;
  aliases: string[];
  source_metadata: Json;
  created_at: string;
  updated_at: string;
};

export type StaffAuthorisation = {
  id: string;
  email: string;
  role: Exclude<StaffRole, "ceo">;
  status: AuthorisationStatus;
  created_by: string | null;
  created_at: string;
  consumed_at: string | null;
  consumed_by: string | null;
  notes: string | null;
};

export type Vehicle = {
  id: string;
  slug: string;
  stock_number: string;
  vin: string | null;
  year: number | null;
  make: string | null;
  model: string | null;
  make_manual: boolean;
  model_manual: boolean;
  make_reference_id: string | null;
  model_reference_id: string | null;
  trim: string | null;
  body: string | null;
  body_description: string | null;
  body_source_value: string | null;
  fuel: string | null;
  transmission: string | null;
  drivetrain: string | null;
  engine: string | null;
  power: string | null;
  exterior: string | null;
  interior: string | null;
  mileage: number;
  title_status: TitleStatus;
  location: string | null;
  price_cents: number;
  currency: "USD";
  export_ready: boolean;
  status: VehicleStatus;
  withdrawn_reason: string | null;
  notes: string | null;
  is_mock: boolean;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  version: number;
  description: string | null;
  features: string[];
  vehicle_condition: "new" | "pre_owned" | null;
  mileage_unit: "mi" | "km";
  horsepower: number | null;
  horsepower_unit: "hp" | "PS" | "kW";
  torque: number | null;
  torque_unit: "lb-ft" | "Nm";
  specifications: { name: string; value: string }[];
};

/** Columns an anonymous visitor can read. Costs, notes and staff fields are absent. */
export type PublicVehicle = {
  id: string;
  slug: string;
  stock_number: string;
  vin: string | null;
  year: number;
  make: string;
  model: string;
  trim: string | null;
  body: string | null;
  body_description: string | null;
  fuel: string | null;
  transmission: string | null;
  drivetrain: string | null;
  engine: string | null;
  power: string | null;
  exterior: string | null;
  interior: string | null;
  mileage: number;
  title_status: TitleStatus;
  location: string | null;
  price_cents: number;
  currency: "USD";
  export_ready: boolean;
  status: "available" | "reserved" | "sold";
  created_at: string;
  approved_at: string | null;
  description: string | null;
  features: string[];
  vehicle_condition: "new" | "pre_owned" | null;
  mileage_unit: "mi" | "km";
  horsepower: number | null;
  horsepower_unit: "hp" | "PS" | "kW";
  torque: number | null;
  torque_unit: "lb-ft" | "Nm";
  specifications: { name: string; value: string }[];
};

/** A published rendition or a public history/inspection file. Paths and Mux ids are absent. */
export type PublicMedia = {
  id: string;
  vehicle_id: string;
  kind: MediaKind;
  sort_order: number;
  frame_index: number | null;
  is_cover: boolean;
  flaw_label: string | null;
  alt_text: string | null;
  document_kind: DocumentKind | null;
  visibility: MediaVisibility | null;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  video_url: string | null;
  status: MediaStatus;
};

export type VehicleCost = {
  id: string;
  vehicle_id: string;
  kind: CostKind;
  amount_cents: number;
  currency: "USD";
  note: string | null;
  corrects_id: string | null;
  recorded_by: string | null;
  recorded_at: string;
};

export type ApprovalRequest = {
  id: string;
  type: ApprovalType;
  status: ApprovalStatus;
  vehicle_id: string | null;
  summary: string;
  payload: Json;
  requested_by: string | null;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  decline_reason: string | null;
};

export type VehicleMedia = {
  id: string;
  vehicle_id: string;
  kind: MediaKind;
  status: MediaStatus;
  sort_order: number;
  frame_index: number | null;
  is_cover: boolean;
  flaw_label: string | null;
  alt_text: string | null;
  document_kind: DocumentKind | null;
  visibility: MediaVisibility;
  original_path: string | null;
  rendition_path: string | null;
  thumb_path: string | null;
  mime_type: string | null;
  byte_size: number | null;
  rendition_bytes: number | null;
  width: number | null;
  height: number | null;
  error: string | null;
  video_provider: VideoProvider | null;
  video_url: string | null;
  mux_upload_id: string | null;
  mux_asset_id: string | null;
  mux_playback_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type SiteSettings = {
  id: string;
  singleton: boolean;
  legal_name: string | null;
  licence: string | null;
  city: string | null;
  year_started: number | null;
  whatsapp_e164: string | null;
  quote_discount_limit_cents: number | null;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  routing: string | null;
  swift: string | null;
  bank_address: string | null;
  wire_notes: string | null;
  zelle_email: string | null;
  business_address: string | null;
  correspondence_address: string | null;
  phone_display: string | null;
  public_email: string | null;
  website_url: string | null;
  default_deposit_cents: number | null;
  updated_at: string;
  updated_by: string | null;
};

export type PublicSiteSettings = {
  legal_name: string | null;
  licence: string | null;
  city: string | null;
  year_started: number | null;
  whatsapp_e164: string | null;
};

export type SitePage = {
  id: string;
  slug: "about" | "contact" | "legal";
  title: string;
  body: string;
  seo_title: string | null;
  seo_description: string | null;
  status: ContentStatus;
  updated_at: string;
  updated_by: string | null;
};

export type PublicSitePage = {
  slug: string;
  title: string;
  body: string;
  seo_title: string | null;
  seo_description: string | null;
};

export type Guide = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  topic: string | null;
  confirmed_on: string | null;
  minutes: number | null;
  seo_title: string | null;
  seo_description: string | null;
  status: ContentStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicGuide = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  topic: string | null;
  confirmed_on: string | null;
  minutes: number | null;
  seo_title: string | null;
  seo_description: string | null;
};

export type Faq = {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  status: ContentStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicFaq = {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
};

export type DealerPlatform = {
  id: string;
  name: string;
  status: ContentStatus;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicPlatform = {
  id: string;
  name: string;
  sort_order: number;
};

export type FeaturedSelection = {
  id: string;
  vehicle_id: string;
  status: ProposalStatus;
  sort_order: number;
  proposed_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicFeatured = {
  id: string;
  sort_order: number;
  approved_at: string | null;
  vehicle_id: string;
  slug: string;
  year: number;
  make: string;
  model: string;
  trim: string | null;
  exterior: string | null;
  location: string | null;
  status: "available" | "reserved" | "sold";
};

export type DeliveryEntry = {
  id: string;
  title: string;
  place: string;
  status: ProposalStatus;
  proposed_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicDelivery = {
  id: string;
  title: string;
  place: string;
  approved_at: string | null;
};

export type PublicSoldStrip = {
  id: string;
  slug: string;
  year: number;
  make: string;
  model: string;
  trim: string | null;
  location: string | null;
  exterior: string | null;
  cover_media_id: string | null;
};

export type Destination = {
  id: string;
  country: string;
  port: string;
  country_manual: boolean;
  port_manual: boolean;
  status: DestinationStatus;
  notes: string | null;
  methods: string | null;
  transit_range: string | null;
  documents_note: string | null;
  rules_confirmed_on: string | null;
  rules_confirmed_by: string | null;
  status_set_by: string | null;
  status_set_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicDestination = Pick<Destination, "id" | "country" | "port" | "status">;

export type DestinationRate = {
  id: string;
  destination_id: string;
  method: string;
  low_cents: number;
  high_cents: number;
  currency: "USD";
  transit_min_days: number | null;
  transit_max_days: number | null;
  valid_from: string;
  valid_until: string | null;
  notes: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicDestinationRate = {
  id: string;
  destination_id: string;
  method: string;
  low_cents: number;
  high_cents: number;
  currency: "USD";
  transit_min_days: number | null;
  transit_max_days: number | null;
  valid_from: string;
  valid_until: string | null;
  confirmed_on: string | null;
};

export type Forwarder = {
  id: string;
  name: string;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Shipment = {
  id: string;
  reference: string;
  vehicle_id: string;
  destination_id: string | null;
  forwarder_id: string | null;
  stage: ShipmentStage;
  method: string | null;
  booking_reference: string | null;
  bill_of_lading: string | null;
  vessel_name: string | null;
  container_number: string | null;
  itn: string | null;
  port_of_loading: string | null;
  consignee_name: string | null;
  arrival_range: string | null;
  delayed: boolean;
  delay_reason: string | null;
  vessel_cutoff_at: string | null;
  deadline_72h_at: string | null;
  last_activity_at: string;
  notes: string | null;
  order_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ShipmentBoardRow = Shipment & {
  deadline_flag: DeadlineFlag;
  stale: boolean;
  checklist_done: number;
  checklist_total: number;
};

export type ShipmentChecklistItem = {
  id: string;
  shipment_id: string;
  item_key: string;
  label: string;
  position: number;
  done: boolean;
  done_at: string | null;
  done_by: string | null;
};

export type ShipmentUpdate = {
  id: string;
  shipment_id: string;
  stage: ShipmentStage | null;
  place: string | null;
  occurred_at: string;
  note: string;
  delayed: boolean;
  delay_reason: string | null;
  new_arrival_range: string | null;
  created_by: string | null;
  created_at: string;
};

export type ShipmentDocument = {
  id: string;
  shipment_id: string;
  kind: ShipmentDocumentKind;
  label: string;
  storage_path: string;
  mime_type: string;
  byte_size: number | null;
  uploaded_by: string | null;
  created_at: string;
};

export type Customer = {
  id: string;
  name: string;
  email: string;
  whatsapp: string | null;
  country: string | null;
  preferred_contact: ContactPreference;
  created_at: string;
  updated_at: string;
};

export type SourcingDetails = {
  make: string | null;
  model: string | null;
  make_reference_id: string | null;
  model_reference_id: string | null;
  variant: string | null;
  year_preference: string | null;
  budget: string | null;
  budget_max: string | null;
  budget_currency: string | null;
  condition: string | null;
  body_style: string | null;
  mileage: string | null;
  color: string | null;
  destination: string | null;
  destination_country: string | null;
  destination_port: string | null;
  destination_country_id: string | null;
  destination_port_id: string | null;
  timeframe: string | null;
};

export type Enquiry = {
  id: string;
  reference: string;
  kind: EnquiryKind;
  customer_id: string;
  vehicle_id: string | null;
  vehicle_snapshot: string | null;
  vehicle_stock_snapshot: string | null;
  destination_id: string | null;
  destination_other: string | null;
  message: string | null;
  subject: string | null;
  preferred_contact: ContactPreference;
  status: EnquiryStatus;
  assigned_to: string | null;
  first_response_at: string | null;
  source_path: string | null;
  created_at: string;
  updated_at: string;
};

export type EnquiryEvent = {
  id: string;
  enquiry_id: string;
  kind: "received" | "status" | "assigned" | "note" | "quote";
  from_status: EnquiryStatus | null;
  to_status: EnquiryStatus | null;
  note: string | null;
  actor_id: string | null;
  at: string;
};

export type VehicleRequest = {
  id: string;
  reference: string;
  name: string;
  email: string;
  phone: string | null;
  preferred_contact: ContactPreference;
  make: string;
  model: string;
  condition: string | null;
  year_range: string | null;
  steering: string | null;
  options: string | null;
  country: string | null;
  port: string | null;
  budget_cents: number | null;
  timing: string | null;
  message: string | null;
  source_path: string | null;
  status: PublicSubmissionStatus;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
};

export type StaffNotificationRead = {
  staff_id: string;
  source_type: DashboardNotificationSource;
  source_id: string;
  read_at: string;
};

export type Quote = {
  id: string;
  number: string | null;
  enquiry_id: string | null;
  customer_id: string;
  vehicle_id: string;
  destination_id: string | null;
  shipping_method: "container" | "roro" | null;
  destination_confirmed_by: string | null;
  destination_confirmed_at: string | null;
  valid_until: string;
  not_included: string;
  customer_note: string | null;
  status: QuoteStatus;
  revision: number;
  previewed_revision: number | null;
  supersedes_id: string | null;
  prepared_by: string | null;
  sent_at: string | null;
  sent_by: string | null;
  sent_to: string | null;
  pdf_path: string | null;
  accepted_on: string | null;
  accepted_by: string | null;
  acceptance_method: AcceptanceMethod | null;
  acceptance_note: string | null;
  declined_at: string | null;
  declined_reason: string | null;
  invoice_status: "to_prepare" | "issued" | null;
  created_at: string;
  updated_at: string;
};

export type QuoteLine = {
  id: string;
  quote_id: string;
  kind: QuoteLineKind;
  label: string;
  amount_cents: number;
  quantity: number;
  unit_price_cents: number;
  discount_percent_basis_points: number | null;
  currency: "USD";
  position: number;
};

export type QuoteLocalCharge = {
  id: string;
  quote_id: string;
  label: string;
  estimate_cents: number | null;
  currency: "USD";
  note: string | null;
  position: number;
};

export type EmailTemplate = {
  id: string;
  key: string;
  version: number;
  audience: TemplateAudience;
  name: string;
  subject: string;
  eyebrow: string | null;
  heading: string;
  body: string;
  button_label: string | null;
  status: TemplateStatus;
  created_by: string | null;
  created_at: string;
  approved_by: string | null;
  approved_at: string | null;
};

export type NotificationLogEntry = {
  id: string;
  at: string;
  template_key: string;
  template_version: number | null;
  audience: TemplateAudience;
  to_email: string;
  subject: string;
  status: NotificationStatus;
  provider: "resend" | "mailpit" | "none";
  provider_id: string | null;
  error: string | null;
  is_test: boolean;
  enquiry_id: string | null;
  quote_id: string | null;
  order_id: string | null;
  sent_by: string | null;
};

export type CustomerCommunication = {
  id: string;
  kind: CustomerCommunicationKind;
  status: CustomerCommunicationStatus;
  enquiry_id: string | null;
  mail_conversation_id: string | null;
  quote_id: string | null;
  order_id: string | null;
  to_email: string;
  to_emails: string[];
  cc_emails: string[];
  bcc_emails: string[];
  from_email: string | null;
  direction: "inbound" | "outbound";
  message_id: string | null;
  in_reply_to: string | null;
  references_header: string | null;
  subject: string;
  text_body: string;
  html_body: string;
  provider: "resend" | "mailpit" | "none";
  provider_id: string | null;
  error: string | null;
  sent_by: string;
  idempotency_key: string;
  created_at: string;
  sent_at: string | null;
};

export type MailConversation = {
  id: string;
  customer_id: string | null;
  enquiry_id: string | null;
  subject: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type MailConversationState = {
  mail_conversation_id: string;
  staff_id: string;
  is_read: boolean;
  is_starred: boolean;
  snoozed_until: string | null;
  archived_at: string | null;
  trashed_at: string | null;
  spam_at: string | null;
  updated_at: string;
};

export type MailDraft = {
  id: string;
  created_by: string;
  mail_conversation_id: string | null;
  enquiry_id: string | null;
  customer_id: string | null;
  compose_mode: "compose" | "reply" | "replyAll" | "forward";
  to_emails: string[];
  cc_emails: string[];
  bcc_emails: string[];
  subject: string;
  text_body: string;
  html_body: string;
  in_reply_to: string | null;
  references_header: string | null;
  created_at: string;
  updated_at: string;
};

export type MailAttachment = {
  id: string;
  created_by: string;
  draft_id: string | null;
  communication_id: string | null;
  storage_path: string;
  filename: string;
  mime_type: "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | "application/msword" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "application/vnd.ms-excel" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  byte_size: number;
  source_kind: "upload" | "quotation" | "invoice" | "vehicle_image" | "business_document";
  source_record_id: string | null;
  created_at: string;
};

export type Order = {
  id: string;
  reference: string | null;
  quote_id: string;
  customer_id: string;
  vehicle_id: string;
  destination_id: string | null;
  status: OrderStatus;
  total_cents: number;
  deposit_cents: number;
  paid_cents: number;
  balance_cents: number;
  payment_ref: string | null;
  reservation_release_on: string | null;
  cancelled_at: string | null;
  cancelled_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type Invoice = {
  id: string;
  order_id: string;
  supersedes_id: string | null;
  number: string | null;
  status: InvoiceDocStatus;
  total_cents: number;
  deposit_cents: number;
  deposit_due: string | null;
  payment_ref: string | null;
  not_included: string;
  customer_note: string | null;
  shipping_method: "container" | "roro" | null;
  notes: string | null;
  revision: number;
  previewed_revision: number | null;
  pdf_path: string | null;
  sent_at: string | null;
  sent_by: string | null;
  sent_to: string | null;
  created_at: string;
  updated_at: string;
};

export type InvoiceLine = {
  id: string;
  invoice_id: string;
  kind: QuoteLineKind;
  label: string;
  amount_cents: number;
  currency: "USD";
  position: number;
};

export type InvoiceLocalCharge = {
  id: string;
  invoice_id: string;
  label: string;
  estimate_cents: number | null;
  currency: "USD";
  note: string | null;
  position: number;
};

export type Payment = {
  id: string;
  order_id: string;
  invoice_id: string;
  kind: PaymentKind;
  amount_cents: number;
  received_on: string;
  bank_reference: string;
  funds_cleared_in_bank: boolean;
  recorded_by: string;
  recorded_at: string;
  corrects_id: string | null;
  created_at: string;
};

export type Receipt = {
  id: string;
  number: string | null;
  payment_id: string;
  order_id: string;
  amount_cents: number;
  paid_to_date_cents: number;
  balance_cents: number;
  paid_in_full: boolean;
  pdf_path: string | null;
  issued_at: string;
  issued_to: string | null;
};

export type Reservation = {
  id: string;
  vehicle_id: string;
  order_id: string;
  status: ReservationStatus;
  created_at: string;
  released_at: string | null;
  released_reason: string | null;
  released_by: string | null;
};

export type OrderOverride = {
  id: string;
  order_id: string;
  step: OrderOverrideStep;
  reason: string;
  recorded_by: string;
  recorded_at: string;
};

export type DocumentCategory = {
  id: string;
  key: string;
  label: string;
  sort_order: number;
  created_at: string;
};

export type DocumentTypeRow = {
  id: string;
  category_id: string;
  key: string;
  label: string;
  layout_key: "letter" | "proforma" | "agreement" | "inspection" | "generic" | "quotation" | "invoice" | "receipt" | null;
  number_kind: string | null;
  workflow: "link" | "generated" | "upload" | "either";
  requires: string[];
  active: boolean;
  sort_order: number;
  created_at: string;
};

export type DocumentTemplate = {
  id: string;
  layout_key: "letter" | "proforma" | "agreement" | "inspection" | "generic" | "quotation" | "invoice" | "receipt";
  name: string;
  terms: string | null;
  closing: string | null;
  signatory_name: string | null;
  signatory_title: string | null;
  active: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type OfficeDocument = {
  id: string;
  reference: string | null;
  title: string;
  category_id: string;
  type_id: string;
  origin: "generated" | "upload";
  status: "draft" | "pending_approval" | "approved" | "issued" | "sent" | "accepted" | "rejected" | "superseded" | "expired" | "archived" | "uploaded" | "available";
  customer_id: string | null;
  vehicle_id: string | null;
  enquiry_id: string | null;
  quote_id: string | null;
  order_id: string | null;
  payment_id: string | null;
  shipment_id: string | null;
  source_table: "quotes" | "invoices" | "receipts" | "vehicle_media" | "shipment_documents" | null;
  source_id: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  description: string | null;
  internal_notes: string | null;
  current_version_id: string | null;
  draft_version_id: string | null;
  supersedes_id: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type DocumentVersion = {
  id: string;
  document_id: string;
  version_number: number;
  status: "draft" | "issued" | "superseded";
  storage_path: string | null;
  mime_type: string | null;
  byte_size: number | null;
  sha256: string | null;
  body_snapshot: Json;
  letterhead_snapshot: Json | null;
  template_id: string | null;
  supersedes_id: string | null;
  change_reason: string | null;
  issued_at: string | null;
  created_by: string | null;
  created_at: string;
};

export type DocumentActivity = {
  id: string;
  at: string;
  actor_id: string | null;
  action: string;
  document_id: string;
  version_id: string | null;
  communication_id: string | null;
  detail: Json;
};

export type AuditEntry = {
  id: number;
  at: string;
  actor_id: string | null;
  actor_role: StaffRole | null;
  action: string;
  table_name: string;
  row_id: string | null;
  before: Json | null;
  after: Json | null;
};

type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      staff_users: Table<StaffUser, Partial<StaffUser> & Pick<StaffUser, "id" | "email" | "name" | "role">, Partial<StaffUser>>;
      form_reference_values: Table<
        FormReferenceValue,
        Pick<FormReferenceValue, "category" | "name"> & Partial<Pick<FormReferenceValue, "parent_id" | "active">>,
        Partial<Pick<FormReferenceValue, "name" | "active" | "aliases">>
      >;
      staff_authorisations: Table<StaffAuthorisation, Partial<StaffAuthorisation> & Pick<StaffAuthorisation, "email" | "role">, Partial<StaffAuthorisation>>;
      vehicles: Table<Vehicle, Partial<Vehicle> & Pick<Vehicle, "price_cents">, Partial<Vehicle>>;
      vehicle_costs: Table<VehicleCost, Partial<VehicleCost> & Pick<VehicleCost, "vehicle_id" | "kind" | "amount_cents">, Partial<VehicleCost>>;
      approval_requests: Table<ApprovalRequest, Partial<ApprovalRequest> & Pick<ApprovalRequest, "type" | "summary">, Partial<ApprovalRequest>>;
      audit_log: Table<AuditEntry, never, never>;
      vehicle_media: Table<
        VehicleMedia,
        Partial<VehicleMedia> & Pick<VehicleMedia, "vehicle_id" | "kind">,
        Partial<VehicleMedia>
      >;
      public_vehicles: Table<PublicVehicle, never, never>;
      public_vehicle_media: Table<PublicMedia, never, never>;
      site_settings: Table<SiteSettings, Partial<SiteSettings>, Partial<SiteSettings>>;
      dealer_platforms: Table<DealerPlatform, Partial<DealerPlatform> & Pick<DealerPlatform, "name">, Partial<DealerPlatform>>;
      site_pages: Table<SitePage, Partial<SitePage> & Pick<SitePage, "slug" | "title">, Partial<SitePage>>;
      guides: Table<Guide, Partial<Guide> & Pick<Guide, "slug" | "title">, Partial<Guide>>;
      faqs: Table<Faq, Partial<Faq> & Pick<Faq, "question">, Partial<Faq>>;
      featured_selections: Table<FeaturedSelection, Partial<FeaturedSelection> & Pick<FeaturedSelection, "vehicle_id">, Partial<FeaturedSelection>>;
      delivery_entries: Table<DeliveryEntry, Partial<DeliveryEntry> & Pick<DeliveryEntry, "title" | "place">, Partial<DeliveryEntry>>;
      public_site_settings: Table<PublicSiteSettings, never, never>;
      public_site_pages: Table<PublicSitePage, never, never>;
      public_guides: Table<PublicGuide, never, never>;
      public_faqs: Table<PublicFaq, never, never>;
      public_platforms: Table<PublicPlatform, never, never>;
      public_featured: Table<PublicFeatured, never, never>;
      public_deliveries: Table<PublicDelivery, never, never>;
      public_sold_strip: Table<PublicSoldStrip, never, never>;
      public_destinations: Table<PublicDestination, never, never>;
      public_destination_rates: Table<PublicDestinationRate, never, never>;
      destinations: Table<Destination, Partial<Destination> & Pick<Destination, "country" | "port">, Partial<Destination>>;
      destination_rates: Table<
        DestinationRate,
        Partial<DestinationRate> & Pick<DestinationRate, "destination_id" | "method" | "low_cents" | "high_cents" | "valid_from">,
        Partial<DestinationRate>
      >;
      forwarders: Table<Forwarder, Partial<Forwarder> & Pick<Forwarder, "name">, Partial<Forwarder>>;
      shipments: Table<Shipment, Partial<Shipment> & Pick<Shipment, "vehicle_id">, Partial<Shipment>>;
      shipment_board: Table<ShipmentBoardRow, never, never>;
      shipment_checklist_items: Table<ShipmentChecklistItem, never, Partial<Pick<ShipmentChecklistItem, "done">>>;
      shipment_updates: Table<
        ShipmentUpdate,
        Partial<ShipmentUpdate> & Pick<ShipmentUpdate, "shipment_id" | "note">,
        never
      >;
      shipment_documents: Table<
        ShipmentDocument,
        Partial<ShipmentDocument> & Pick<ShipmentDocument, "shipment_id" | "label" | "storage_path" | "mime_type">,
        never
      >;
      customers: Table<Customer, never, Partial<Customer>>;
      enquiries: Table<Enquiry, never, Partial<Enquiry>>;
      enquiry_sourcing_details: Table<SourcingDetails & { enquiry_id: string }, never, never>;
      enquiry_events: Table<EnquiryEvent, Partial<EnquiryEvent> & Pick<EnquiryEvent, "enquiry_id" | "kind">, never>;
      quotes: Table<Quote, never, Partial<Quote>>;
      quote_lines: Table<QuoteLine, Partial<QuoteLine> & Pick<QuoteLine, "quote_id" | "kind" | "label" | "amount_cents">, Partial<QuoteLine>>;
      quote_local_charges: Table<
        QuoteLocalCharge,
        Partial<QuoteLocalCharge> & Pick<QuoteLocalCharge, "quote_id" | "label">,
        Partial<QuoteLocalCharge>
      >;
      email_templates: Table<
        EmailTemplate,
        Partial<EmailTemplate> & Pick<EmailTemplate, "key" | "audience" | "name" | "subject" | "heading" | "body">,
        Partial<EmailTemplate>
      >;
      customer_communications: Table<
        CustomerCommunication,
        Partial<CustomerCommunication> & Pick<CustomerCommunication, "kind" | "to_email" | "subject" | "text_body" | "html_body" | "sent_by" | "idempotency_key">,
        Partial<CustomerCommunication>
      >;
      mail_conversations: Table<
        MailConversation,
        Partial<MailConversation>,
        Partial<MailConversation>
      >;
      mail_conversation_states: Table<
        MailConversationState,
        Partial<MailConversationState> & Pick<MailConversationState, "mail_conversation_id" | "staff_id">,
        Partial<MailConversationState>
      >;
      mail_drafts: Table<MailDraft, Partial<MailDraft> & Pick<MailDraft, "created_by">, Partial<MailDraft>>;
      mail_attachments: Table<
        MailAttachment,
        Partial<MailAttachment> & Pick<MailAttachment, "created_by" | "storage_path" | "filename" | "mime_type" | "byte_size">,
        Partial<MailAttachment>
      >;
      vehicle_requests: Table<VehicleRequest, never, Partial<VehicleRequest>>;
      staff_notification_reads: Table<
        StaffNotificationRead,
        Pick<StaffNotificationRead, "staff_id" | "source_type" | "source_id"> & Partial<Pick<StaffNotificationRead, "read_at">>,
        Partial<Pick<StaffNotificationRead, "read_at">>
      >;
      notification_log: Table<
        NotificationLogEntry,
        Partial<NotificationLogEntry> &
          Pick<NotificationLogEntry, "template_key" | "audience" | "to_email" | "subject" | "status" | "provider">,
        never
      >;
      orders: Table<Order, never, never>;
      invoices: Table<Invoice, never, never>;
      invoice_lines: Table<InvoiceLine, never, never>;
      invoice_local_charges: Table<InvoiceLocalCharge, never, never>;
      payments: Table<Payment, never, never>;
      receipts: Table<Receipt, never, never>;
      reservations: Table<Reservation, never, never>;
      order_overrides: Table<OrderOverride, never, never>;
      document_categories: Table<DocumentCategory, Partial<DocumentCategory> & Pick<DocumentCategory, "key" | "label" | "sort_order">, Partial<DocumentCategory>>;
      document_types: Table<DocumentTypeRow, Partial<DocumentTypeRow> & Pick<DocumentTypeRow, "category_id" | "key" | "label" | "workflow" | "sort_order">, Partial<DocumentTypeRow>>;
      document_templates: Table<DocumentTemplate, Partial<DocumentTemplate> & Pick<DocumentTemplate, "layout_key" | "name">, Partial<DocumentTemplate>>;
      documents: Table<OfficeDocument, Partial<OfficeDocument> & Pick<OfficeDocument, "title" | "category_id" | "type_id" | "origin" | "status">, Partial<OfficeDocument>>;
      document_versions: Table<DocumentVersion, Partial<DocumentVersion> & Pick<DocumentVersion, "document_id" | "version_number" | "status">, Partial<DocumentVersion>>;
      document_activity: Table<DocumentActivity, Partial<DocumentActivity> & Pick<DocumentActivity, "action" | "document_id">, never>;
    };
    Views: Record<string, never>;
    Functions: {
      search_active_vehicle_models: {
        Args: { p_make_id: string; p_search: string; p_offset: number };
        Returns: { id: string; name: string; parent_id: string; aliases: string[] }[];
      };
      form_reference_usage_all: { Args: Record<string, never>; Returns: { id: string; usage_count: number }[] };
      approve_vehicle: { Args: { p_id: string }; Returns: Vehicle };
      decline_vehicle: { Args: { p_id: string; p_reason: string }; Returns: Vehicle };
      propose_vehicle_change: { Args: { p_vehicle_id: string; p_payload: Json; p_reason: string }; Returns: ApprovalRequest };
      approve_vehicle_change: { Args: { p_id: string }; Returns: Vehicle };
      decline_approval: { Args: { p_id: string; p_reason: string }; Returns: ApprovalRequest };
      propose_featured: { Args: { p_vehicle_id: string }; Returns: FeaturedSelection };
      approve_featured: { Args: { p_id: string }; Returns: FeaturedSelection };
      withdraw_featured: { Args: { p_id: string }; Returns: FeaturedSelection };
      propose_delivery: { Args: { p_title: string; p_place: string }; Returns: DeliveryEntry };
      approve_delivery: { Args: { p_id: string }; Returns: DeliveryEntry };
      withdraw_delivery: { Args: { p_id: string }; Returns: DeliveryEntry };
      consume_authorisation: { Args: { p_authorisation_id: string; p_user_id: string; p_name: string }; Returns: StaffUser };
      log_event: { Args: { p_action: string; p_table: string; p_row: string; p_after?: Json }; Returns: undefined };
      next_stock_number: { Args: Record<string, never>; Returns: string };
      next_shipment_reference: { Args: Record<string, never>; Returns: string };
      auth_role: { Args: Record<string, never>; Returns: StaffRole };
      is_aal2: { Args: Record<string, never>; Returns: boolean };
      begin_media_upload: {
        Args: {
          p_vehicle_id: string;
          p_kind: MediaKind;
          p_mime: string;
          p_alt: string;
          p_document_kind?: DocumentKind | null;
          p_visibility?: MediaVisibility;
        };
        Returns: VehicleMedia;
      };
      reorder_vehicle_media: {
        Args: { p_vehicle_id: string; p_kind: MediaKind; p_ids: string[] };
        Returns: undefined;
      };
      submit_enquiry: {
        Args: {
          p_kind: EnquiryKind;
          p_name: string;
          p_email: string;
          p_whatsapp: string | null;
          p_preferred: ContactPreference;
          p_vehicle_id: string | null;
          p_destination_id: string | null;
          p_destination_other: string | null;
          p_message: string | null;
          p_rate_key: string;
          p_source_path: string | null;
          p_subject?: string | null;
        };
        Returns: { enquiry_id: string; reference: string }[];
      };
      submit_sourcing_enquiry: {
        Args: {
          p_name: string;
          p_email: string;
          p_whatsapp: string | null;
          p_preferred: ContactPreference;
          p_vehicle_id: string | null;
          p_destination_id: string | null;
          p_destination_other: string | null;
          p_message: string | null;
          p_rate_key: string;
          p_source_path: string | null;
          p_details: SourcingDetails;
        };
        Returns: { enquiry_id: string; reference: string }[];
      };
      create_quote: { Args: { p_enquiry_id: string; p_destination_id: string | null }; Returns: Quote };
      create_sourcing_quote: { Args: { p_enquiry_id: string; p_destination_id: string | null; p_vehicle_id: string }; Returns: Quote };
      preview_quote: { Args: { p_id: string }; Returns: Quote };
      send_quote: { Args: { p_id: string }; Returns: Quote };
      attach_quote_pdf: { Args: { p_id: string; p_path: string }; Returns: Quote };
      expire_quotes: { Args: Record<string, never>; Returns: number };
      record_quote_acceptance: {
        Args: { p_id: string; p_method: AcceptanceMethod; p_accepted_on: string; p_note: string | null };
        Returns: Quote;
      };
      record_quote_declined: { Args: { p_id: string; p_reason: string }; Returns: Quote };
      new_quote_version: { Args: { p_id: string }; Returns: Quote };
      request_quote_discount: { Args: { p_quote_id: string }; Returns: ApprovalRequest };
      approve_quote_discount: { Args: { p_id: string }; Returns: ApprovalRequest };
      quote_problems: { Args: { p_id: string }; Returns: { reason: string }[] };
      quote_blocking_reasons: { Args: { p_id: string }; Returns: { reason: string }[] };
      quote_total_cents: { Args: { p_id: string }; Returns: number };
      quote_discount_cents: { Args: { p_id: string }; Returns: number };
      save_invoice: {
        Args: { p_id: string; p_deposit_cents: number; p_deposit_due: string | null; p_notes: string | null };
        Returns: Invoice;
      };
      preview_invoice: { Args: { p_id: string }; Returns: Invoice };
      send_invoice: { Args: { p_id: string }; Returns: Invoice };
      attach_invoice_pdf: { Args: { p_id: string; p_path: string }; Returns: Invoice };
      new_invoice_version: { Args: { p_id: string }; Returns: Invoice };
      record_payment: {
        Args: {
          p_order_id: string;
          p_amount_cents: number;
          p_received_on: string;
          p_kind: PaymentKind;
          p_bank_reference: string;
          p_funds_cleared_in_bank: boolean;
        };
        Returns: Receipt;
      };
      attach_receipt_pdf: { Args: { p_id: string; p_path: string }; Returns: Receipt };
      record_order_override: { Args: { p_order_id: string; p_step: OrderOverrideStep; p_reason: string }; Returns: OrderOverride };
      request_money_approval: {
        Args: { p_type: ApprovalType; p_order_id: string; p_summary: string; p_payload: Json };
        Returns: ApprovalRequest;
      };
      approve_money_approval: { Args: { p_id: string }; Returns: ApprovalRequest };
      cancel_order: { Args: { p_id: string; p_reason: string }; Returns: Order };
      set_order_status: { Args: { p_id: string; p_status: OrderStatus }; Returns: Order };
      order_allows_step: { Args: { p_order_id: string; p_step: OrderOverrideStep }; Returns: boolean };
      next_office_number: { Args: { p_kind: string }; Returns: string };
      can_documents: { Args: Record<string, never>; Returns: boolean };
      document_transition_ok: { Args: { p_from: string; p_to: string; p_origin: string }; Returns: boolean };
    };
    Enums: {
      staff_role: StaffRole;
      staff_status: StaffStatus;
      authorisation_status: AuthorisationStatus;
      vehicle_status: VehicleStatus;
      title_status: TitleStatus;
      cost_kind: CostKind;
      approval_type: ApprovalType;
      approval_status: ApprovalStatus;
      media_kind: MediaKind;
      media_status: MediaStatus;
      document_kind: DocumentKind;
      media_visibility: MediaVisibility;
      video_provider: VideoProvider;
      content_status: ContentStatus;
      enquiry_kind: EnquiryKind;
      enquiry_status: EnquiryStatus;
      contact_preference: ContactPreference;
      destination_status: DestinationStatus;
      shipment_stage: ShipmentStage;
      shipment_document_kind: ShipmentDocumentKind;
      quote_status: QuoteStatus;
      quote_line_kind: QuoteLineKind;
      acceptance_method: AcceptanceMethod;
      template_status: TemplateStatus;
      template_audience: TemplateAudience;
      notification_status: NotificationStatus;
      public_submission_status: PublicSubmissionStatus;
      order_status: OrderStatus;
      invoice_doc_status: InvoiceDocStatus;
      payment_kind: PaymentKind;
      reservation_status: ReservationStatus;
      order_override_step: OrderOverrideStep;
    };
    CompositeTypes: Record<string, never>;
  };
};
