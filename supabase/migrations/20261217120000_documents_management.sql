-- Documents office: a CEO registry for letters, uploads, and generated files.
-- Quotations, invoices, receipts, payments, and their totals stay on the existing tables.
-- Issued version files are never replaced. Company letterhead is snapshotted onto the version.

ALTER TABLE site_settings
  ADD COLUMN phone_display text,
  ADD COLUMN public_email text,
  ADD COLUMN website_url text;

ALTER TABLE site_settings
  ADD CONSTRAINT site_settings_phone_display_len CHECK (phone_display IS NULL OR char_length(phone_display) BETWEEN 3 AND 40),
  ADD CONSTRAINT site_settings_public_email_len CHECK (public_email IS NULL OR char_length(public_email) BETWEEN 3 AND 120),
  ADD CONSTRAINT site_settings_website_url_len CHECK (website_url IS NULL OR char_length(website_url) BETWEEN 4 AND 200);

UPDATE site_settings
SET phone_display = COALESCE(phone_display, '+1 (425) 324-4669'),
    public_email = COALESCE(public_email, 'ceo@raptorsag.com'),
    website_url = COALESCE(website_url, 'https://raptorsag.com')
WHERE singleton;

CREATE OR REPLACE FUNCTION can_documents()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT is_aal2() AND auth_role() = 'ceo';
$$;

CREATE TABLE document_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  label text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 80),
  sort_order integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE document_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES document_categories (id),
  key text NOT NULL UNIQUE CHECK (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  label text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 80),
  layout_key text CHECK (layout_key IS NULL OR layout_key IN ('letter', 'proforma', 'agreement', 'inspection', 'generic', 'quotation', 'invoice', 'receipt')),
  number_kind text CHECK (number_kind IS NULL OR number_kind ~ '^[A-Z]{1,4}$'),
  workflow text NOT NULL CHECK (workflow IN ('link', 'generated', 'upload', 'either')),
  requires text[] NOT NULL DEFAULT '{}' CHECK (requires <@ ARRAY['customer', 'vehicle', 'enquiry', 'quote', 'order', 'payment', 'shipment']::text[]),
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE document_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout_key text NOT NULL CHECK (layout_key IN ('letter', 'proforma', 'agreement', 'inspection', 'generic', 'quotation', 'invoice', 'receipt')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  terms text CHECK (terms IS NULL OR char_length(terms) <= 4000),
  closing text CHECK (closing IS NULL OR char_length(closing) <= 120),
  signatory_name text CHECK (signatory_name IS NULL OR char_length(signatory_name) <= 120),
  signatory_title text CHECK (signatory_title IS NULL OR char_length(signatory_title) <= 120),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES staff_users (id),
  updated_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX document_templates_one_active ON document_templates (layout_key) WHERE active;

CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text UNIQUE CHECK (reference IS NULL OR reference ~ '^[A-Z]{1,4}-[0-9]{4}-[0-9]{4,}$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 180),
  category_id uuid NOT NULL REFERENCES document_categories (id),
  type_id uuid NOT NULL REFERENCES document_types (id),
  origin text NOT NULL CHECK (origin IN ('generated', 'upload')),
  status text NOT NULL CHECK (status IN (
    'draft', 'pending_approval', 'approved', 'issued', 'sent', 'accepted', 'rejected',
    'superseded', 'expired', 'archived', 'uploaded', 'available'
  )),
  customer_id uuid REFERENCES customers (id),
  vehicle_id uuid REFERENCES vehicles (id),
  enquiry_id uuid REFERENCES enquiries (id),
  quote_id uuid REFERENCES quotes (id),
  order_id uuid REFERENCES orders (id),
  payment_id uuid REFERENCES payments (id),
  shipment_id uuid REFERENCES shipments (id),
  source_table text CHECK (source_table IS NULL OR source_table IN ('quotes', 'invoices', 'receipts', 'vehicle_media', 'shipment_documents')),
  source_id uuid,
  issue_date date,
  expiry_date date,
  description text CHECK (description IS NULL OR char_length(description) <= 4000),
  internal_notes text CHECK (internal_notes IS NULL OR char_length(internal_notes) <= 4000),
  current_version_id uuid,
  draft_version_id uuid,
  supersedes_id uuid REFERENCES documents (id),
  created_by uuid REFERENCES staff_users (id),
  updated_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documents_source_pair CHECK ((source_table IS NULL) = (source_id IS NULL))
);

CREATE UNIQUE INDEX documents_source_once ON documents (source_table, source_id) WHERE source_id IS NOT NULL;
CREATE INDEX documents_category_idx ON documents (category_id, status, created_at DESC);
CREATE INDEX documents_customer_idx ON documents (customer_id, created_at DESC);
CREATE INDEX documents_vehicle_idx ON documents (vehicle_id, created_at DESC);
CREATE INDEX documents_expiry_idx ON documents (expiry_date) WHERE expiry_date IS NOT NULL AND status NOT IN ('archived', 'superseded', 'expired');

CREATE TABLE document_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  status text NOT NULL CHECK (status IN ('draft', 'issued', 'superseded')),
  storage_path text CHECK (storage_path IS NULL OR char_length(storage_path) BETWEEN 3 AND 300),
  mime_type text,
  byte_size bigint CHECK (byte_size IS NULL OR byte_size BETWEEN 1 AND 10485760),
  sha256 text CHECK (sha256 IS NULL OR sha256 ~ '^[a-f0-9]{64}$'),
  body_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  letterhead_snapshot jsonb,
  template_id uuid REFERENCES document_templates (id),
  supersedes_id uuid REFERENCES document_versions (id),
  change_reason text CHECK (change_reason IS NULL OR char_length(change_reason) BETWEEN 3 AND 500),
  issued_at timestamptz,
  created_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version_number)
);

CREATE UNIQUE INDEX document_versions_one_draft ON document_versions (document_id) WHERE status = 'draft';
CREATE INDEX document_versions_document_idx ON document_versions (document_id, version_number DESC);

ALTER TABLE documents
  ADD CONSTRAINT documents_current_version_fk FOREIGN KEY (current_version_id) REFERENCES document_versions (id),
  ADD CONSTRAINT documents_draft_version_fk FOREIGN KEY (draft_version_id) REFERENCES document_versions (id);

CREATE TABLE document_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid REFERENCES staff_users (id),
  action text NOT NULL CHECK (char_length(action) BETWEEN 2 AND 40),
  document_id uuid NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  version_id uuid REFERENCES document_versions (id),
  communication_id uuid REFERENCES customer_communications (id),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX document_activity_document_idx ON document_activity (document_id, at DESC);

CREATE OR REPLACE FUNCTION documents_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM document_versions
      WHERE document_id = OLD.id AND status <> 'draft'
    ) THEN
      RAISE EXCEPTION 'A document that already has a stored version is archived, not deleted.';
    END IF;
    IF OLD.origin = 'upload' AND EXISTS (SELECT 1 FROM document_versions WHERE document_id = OLD.id) THEN
      RAISE EXCEPTION 'Uploaded files are archived, not deleted.';
    END IF;
    IF OLD.origin = 'generated' AND OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Only an unissued draft can be deleted. Archive the document instead.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.origin = 'generated' AND NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'A generated document starts as a draft.';
    END IF;
    IF NEW.origin = 'upload' AND NEW.status NOT IN ('uploaded', 'available') THEN
      RAISE EXCEPTION 'An uploaded document starts as uploaded or available.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.category_id IS DISTINCT FROM OLD.category_id
    OR NEW.type_id IS DISTINCT FROM OLD.type_id
    OR NEW.origin IS DISTINCT FROM OLD.origin
    OR NEW.source_table IS DISTINCT FROM OLD.source_table
    OR NEW.source_id IS DISTINCT FROM OLD.source_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Document classification and source links stay as first recorded.';
  END IF;

  IF OLD.reference IS NOT NULL AND NEW.reference IS DISTINCT FROM OLD.reference THEN
    RAISE EXCEPTION 'A document reference is never reused or rewritten.';
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status AND NOT document_transition_ok(OLD.status, NEW.status, OLD.origin) THEN
    RAISE EXCEPTION 'That status change is not available for this document.';
  END IF;

  IF (OLD.status, NEW.status) IN (('rejected', 'draft'), ('pending_approval', 'draft'), ('approved', 'draft'))
    AND EXISTS (
      SELECT 1 FROM document_versions
      WHERE document_id = OLD.id AND status IN ('issued', 'superseded')
    )
  THEN
    RAISE EXCEPTION 'An issued document stays on its version history. Start a new version instead of returning it to draft.';
  END IF;

  IF OLD.origin = 'generated' AND EXISTS (
    SELECT 1 FROM document_versions
    WHERE document_id = OLD.id AND status IN ('issued', 'superseded')
  ) THEN
    IF NEW.title IS DISTINCT FROM OLD.title
      OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
      OR NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id
      OR NEW.enquiry_id IS DISTINCT FROM OLD.enquiry_id
      OR NEW.quote_id IS DISTINCT FROM OLD.quote_id
      OR NEW.order_id IS DISTINCT FROM OLD.order_id
      OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
      OR NEW.shipment_id IS DISTINCT FROM OLD.shipment_id
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.expiry_date IS DISTINCT FROM OLD.expiry_date
      OR (OLD.issue_date IS NOT NULL AND NEW.issue_date IS DISTINCT FROM OLD.issue_date)
    THEN
      RAISE EXCEPTION 'Issued documents keep their original details. Start a new version to change the contents.';
    END IF;
  END IF;

  IF OLD.origin = 'upload' AND OLD.status = 'archived' THEN
    IF NEW.title IS DISTINCT FROM OLD.title
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.expiry_date IS DISTINCT FROM OLD.expiry_date
      OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
      OR NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id
    THEN
      RAISE EXCEPTION 'Archived uploads keep their recorded details.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION document_transition_ok(p_from text, p_to text, p_origin text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_origin
    WHEN 'generated' THEN (p_from, p_to) IN (
      ('draft', 'pending_approval'),
      ('draft', 'archived'),
      ('pending_approval', 'approved'),
      ('pending_approval', 'rejected'),
      ('pending_approval', 'draft'),
      ('rejected', 'draft'),
      ('rejected', 'archived'),
      ('approved', 'issued'),
      ('approved', 'draft'),
      ('issued', 'sent'),
      ('issued', 'accepted'),
      ('issued', 'rejected'),
      ('issued', 'superseded'),
      ('issued', 'expired'),
      ('issued', 'archived'),
      ('sent', 'accepted'),
      ('sent', 'rejected'),
      ('sent', 'issued'),
      ('sent', 'expired'),
      ('sent', 'archived'),
      ('sent', 'superseded'),
      ('accepted', 'issued'),
      ('accepted', 'archived'),
      ('superseded', 'archived'),
      ('expired', 'issued'),
      ('expired', 'archived')
    )
    WHEN 'upload' THEN (p_from, p_to) IN (
      ('uploaded', 'available'),
      ('uploaded', 'archived'),
      ('available', 'archived'),
      ('available', 'expired'),
      ('expired', 'archived')
    )
    ELSE false
  END;
$$;

CREATE OR REPLACE FUNCTION document_versions_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Issued and superseded files are kept.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'superseded' THEN
    RAISE EXCEPTION 'A superseded version is kept as it was issued.';
  END IF;

  IF OLD.status = 'issued' THEN
    IF NEW.status = 'superseded'
      AND NEW.storage_path IS NOT DISTINCT FROM OLD.storage_path
      AND NEW.mime_type IS NOT DISTINCT FROM OLD.mime_type
      AND NEW.byte_size IS NOT DISTINCT FROM OLD.byte_size
      AND NEW.sha256 IS NOT DISTINCT FROM OLD.sha256
      AND NEW.body_snapshot IS NOT DISTINCT FROM OLD.body_snapshot
      AND NEW.letterhead_snapshot IS NOT DISTINCT FROM OLD.letterhead_snapshot
      AND NEW.template_id IS NOT DISTINCT FROM OLD.template_id
      AND NEW.issued_at IS NOT DISTINCT FROM OLD.issued_at
    THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'An issued file cannot be overwritten. Create a new version.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION document_activity_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Document activity is append-only.';
END;
$$;

CREATE TRIGGER documents_guard
  BEFORE INSERT OR UPDATE OR DELETE ON documents
  FOR EACH ROW EXECUTE FUNCTION documents_guard();

CREATE TRIGGER documents_updated_at
  BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER document_versions_guard
  BEFORE UPDATE OR DELETE ON document_versions
  FOR EACH ROW EXECUTE FUNCTION document_versions_guard();

CREATE TRIGGER document_templates_updated_at
  BEFORE UPDATE ON document_templates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER document_activity_guard
  BEFORE UPDATE OR DELETE ON document_activity
  FOR EACH ROW EXECUTE FUNCTION document_activity_guard();

CREATE TRIGGER document_categories_audit
  AFTER INSERT OR UPDATE OR DELETE ON document_categories
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER document_types_audit
  AFTER INSERT OR UPDATE OR DELETE ON document_types
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER document_templates_audit
  AFTER INSERT OR UPDATE OR DELETE ON document_templates
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER documents_audit
  AFTER INSERT OR UPDATE OR DELETE ON documents
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER document_versions_audit
  AFTER INSERT OR UPDATE OR DELETE ON document_versions
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER document_activity_audit
  AFTER INSERT ON document_activity
  FOR EACH ROW EXECUTE FUNCTION audit_row();

CREATE OR REPLACE FUNCTION next_office_number(p_kind text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT can_documents() THEN
    RAISE EXCEPTION 'Only the CEO can number documents';
  END IF;
  IF p_kind IS NULL OR p_kind !~ '^[A-Z]{1,4}$' THEN
    RAISE EXCEPTION 'Invalid document number kind';
  END IF;
  RETURN next_document_number(p_kind);
END;
$$;

REVOKE ALL ON FUNCTION can_documents(), document_transition_ok(text, text, text), next_office_number(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION can_documents(), document_transition_ok(text, text, text), next_office_number(text) TO authenticated;
GRANT EXECUTE ON FUNCTION can_documents(), next_office_number(text) TO service_role;

REVOKE ALL ON document_categories, document_types, document_templates, documents, document_versions, document_activity
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON document_categories, document_types, document_templates, documents, document_versions TO authenticated;
GRANT SELECT, INSERT ON document_activity TO authenticated;
GRANT ALL ON document_categories, document_types, document_templates, documents, document_versions, document_activity TO service_role;
REVOKE UPDATE, DELETE, TRUNCATE ON document_activity FROM authenticated, anon, service_role;

ALTER TABLE document_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_activity ENABLE ROW LEVEL SECURITY;

CREATE POLICY document_categories_ceo ON document_categories
  FOR ALL USING (can_documents()) WITH CHECK (can_documents());
CREATE POLICY document_types_ceo ON document_types
  FOR ALL USING (can_documents()) WITH CHECK (can_documents());
CREATE POLICY document_templates_ceo ON document_templates
  FOR ALL USING (can_documents()) WITH CHECK (can_documents());
CREATE POLICY documents_ceo ON documents
  FOR ALL USING (can_documents()) WITH CHECK (can_documents());
CREATE POLICY document_versions_ceo ON document_versions
  FOR ALL USING (can_documents()) WITH CHECK (can_documents());
CREATE POLICY document_activity_select ON document_activity
  FOR SELECT USING (can_documents());
CREATE POLICY document_activity_insert ON document_activity
  FOR INSERT WITH CHECK (can_documents() AND actor_id = auth.uid());

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-documents',
  'business-documents',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

ALTER TABLE mail_attachments DROP CONSTRAINT mail_attachments_mime_type_check;
ALTER TABLE mail_attachments ADD CONSTRAINT mail_attachments_mime_type_check CHECK (
  mime_type IN (
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )
);

ALTER TABLE mail_attachments DROP CONSTRAINT mail_attachments_source_kind_check;
ALTER TABLE mail_attachments ADD CONSTRAINT mail_attachments_source_kind_check CHECK (
  source_kind IN ('upload', 'quotation', 'invoice', 'vehicle_image', 'business_document')
);

UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]
WHERE id = 'mail-attachments';

DROP POLICY audit_select ON audit_log;
CREATE POLICY audit_select ON audit_log
  FOR SELECT USING (
    is_aal2() AND (
      auth_role() = 'ceo'
      OR (
        auth_role() = 'administrator'
        AND table_name NOT IN (
          'customers', 'enquiries', 'enquiry_events', 'quotes', 'quote_lines', 'quote_local_charges',
          'email_templates', 'notification_log', 'orders', 'invoices', 'invoice_lines',
          'invoice_local_charges', 'payments', 'receipts', 'reservations', 'order_overrides',
          'document_categories', 'document_types', 'document_templates', 'documents',
          'document_versions', 'document_activity'
        )
      )
    )
  );

INSERT INTO document_categories (key, label, sort_order) VALUES
  ('commercial', 'Commercial Documents', 10),
  ('vehicle', 'Vehicle Documents', 20),
  ('shipping', 'Shipping & Export', 30),
  ('customer', 'Customer Documents', 40),
  ('acquisition', 'Acquisition & Supplier Documents', 50),
  ('general', 'General Business Documents', 60),
  ('letters', 'Official Letters', 70);

INSERT INTO document_types (category_id, key, label, layout_key, number_kind, workflow, requires, sort_order)
SELECT c.id, v.key, v.label, v.layout_key, v.number_kind, v.workflow, v.requires, v.sort_order
FROM document_categories c
JOIN (VALUES
  ('commercial', 'quotation', 'Quotations', NULL::text, NULL::text, 'link', ARRAY[]::text[], 10),
  ('commercial', 'proforma', 'Proforma invoices', 'proforma', 'PFM', 'generated', ARRAY['quote']::text[], 20),
  ('commercial', 'commercial_invoice', 'Commercial invoices', NULL, NULL, 'link', ARRAY[]::text[], 30),
  ('commercial', 'purchase_order', 'Purchase orders', 'generic', 'PO', 'generated', ARRAY[]::text[], 40),
  ('commercial', 'sales_agreement', 'Sales agreements', 'agreement', 'AGR', 'generated', ARRAY['customer']::text[], 50),
  ('commercial', 'receipt', 'Receipts', NULL, NULL, 'link', ARRAY[]::text[], 60),
  ('commercial', 'payment_confirmation', 'Payment confirmations', 'generic', 'PCN', 'generated', ARRAY['payment']::text[], 70),
  ('vehicle', 'vehicle_registration', 'Vehicle registration documents', 'generic', 'VRG', 'either', ARRAY['vehicle']::text[], 10),
  ('vehicle', 'ownership', 'Ownership documents', 'generic', 'OWN', 'either', ARRAY['vehicle']::text[], 20),
  ('vehicle', 'vehicle_inspection', 'Inspection reports', 'inspection', 'INS', 'either', ARRAY['vehicle']::text[], 30),
  ('vehicle', 'condition_report', 'Vehicle condition reports', 'inspection', 'VCR', 'either', ARRAY['vehicle']::text[], 40),
  ('vehicle', 'vehicle_certificate', 'Vehicle certificates', 'generic', 'VCT', 'either', ARRAY['vehicle']::text[], 50),
  ('vehicle', 'vehicle_supporting', 'Supporting vehicle files', NULL, NULL, 'upload', ARRAY['vehicle']::text[], 60),
  ('shipping', 'bill_of_lading', 'Bills of lading', NULL, NULL, 'upload', ARRAY[]::text[], 10),
  ('shipping', 'export_documentation', 'Export documentation', NULL, NULL, 'upload', ARRAY[]::text[], 20),
  ('shipping', 'customs_documentation', 'Customs documentation', NULL, NULL, 'upload', ARRAY[]::text[], 30),
  ('shipping', 'shipping_invoice', 'Shipping invoices', 'generic', 'SHI', 'either', ARRAY[]::text[], 40),
  ('shipping', 'freight_document', 'Freight documents', NULL, NULL, 'upload', ARRAY[]::text[], 50),
  ('shipping', 'port_delivery', 'Port and delivery documents', NULL, NULL, 'upload', ARRAY[]::text[], 60),
  ('customer', 'customer_provided', 'Customer-provided documents', NULL, NULL, 'upload', ARRAY['customer']::text[], 10),
  ('customer', 'identity', 'Identity and verification documents', NULL, NULL, 'upload', ARRAY['customer']::text[], 20),
  ('customer', 'signed_agreement', 'Signed agreements', NULL, NULL, 'upload', ARRAY['customer']::text[], 30),
  ('customer', 'correspondence_attachment', 'Correspondence attachments', NULL, NULL, 'upload', ARRAY['customer']::text[], 40),
  ('customer', 'customer_other', 'Other customer-related files', NULL, NULL, 'upload', ARRAY['customer']::text[], 50),
  ('acquisition', 'acquisition_document', 'Vehicle acquisition documents', NULL, NULL, 'upload', ARRAY[]::text[], 10),
  ('acquisition', 'supplier_invoice', 'Supplier invoices', NULL, NULL, 'upload', ARRAY[]::text[], 20),
  ('acquisition', 'purchase_confirmation', 'Purchase confirmations', 'generic', 'SPC', 'either', ARRAY[]::text[], 30),
  ('acquisition', 'acquisition_inspection', 'Inspection reports', 'inspection', 'AIN', 'either', ARRAY[]::text[], 40),
  ('acquisition', 'supplier_agreement', 'Supplier agreements', 'agreement', 'SAG', 'either', ARRAY[]::text[], 50),
  ('acquisition', 'acquisition_other', 'Other acquisition-related documents', NULL, NULL, 'upload', ARRAY[]::text[], 60),
  ('general', 'company_document', 'Company documents', NULL, NULL, 'upload', ARRAY[]::text[], 10),
  ('general', 'internal_policy', 'Internal policies', 'generic', 'POL', 'either', ARRAY[]::text[], 20),
  ('general', 'administrative', 'Administrative documents', NULL, NULL, 'upload', ARRAY[]::text[], 30),
  ('general', 'legal_agreement', 'Legal agreements', 'agreement', 'LEG', 'either', ARRAY[]::text[], 40),
  ('general', 'operational_record', 'Operational records', NULL, NULL, 'upload', ARRAY[]::text[], 50),
  ('general', 'business_other', 'Other business documents', NULL, NULL, 'upload', ARRAY[]::text[], 60),
  ('letters', 'business_correspondence', 'Business correspondence', 'letter', 'LTR', 'generated', ARRAY[]::text[], 10),
  ('letters', 'introduction_letter', 'Introduction letters', 'letter', 'LTR', 'generated', ARRAY[]::text[], 20),
  ('letters', 'customer_confirmation', 'Customer confirmation letters', 'letter', 'LTR', 'generated', ARRAY['customer']::text[], 30),
  ('letters', 'authorisation_letter', 'Authorisation letters', 'letter', 'LTR', 'generated', ARRAY[]::text[], 40),
  ('letters', 'supplier_correspondence', 'Supplier correspondence', 'letter', 'LTR', 'generated', ARRAY[]::text[], 50),
  ('letters', 'offer_letter', 'Offer letters', 'letter', 'LTR', 'generated', ARRAY[]::text[], 60),
  ('letters', 'acknowledgement_letter', 'Acknowledgement letters', 'letter', 'LTR', 'generated', ARRAY[]::text[], 70),
  ('letters', 'custom_letter', 'Custom letters', 'letter', 'LTR', 'generated', ARRAY[]::text[], 80)
) AS v(category_key, key, label, layout_key, number_kind, workflow, requires, sort_order)
  ON c.key = v.category_key;

INSERT INTO document_templates (layout_key, name, terms, closing, signatory_title, active) VALUES
  ('letter', 'Official letter', NULL, 'Yours sincerely,', 'Chief Executive Officer', true),
  ('proforma', 'Proforma invoice', 'This proforma restates the current quotation. It is not a tax invoice, it does not create a payable balance, and it does not record a payment.', 'Authorised by', 'Chief Executive Officer', true),
  ('agreement', 'Agreement', 'This document records the terms named in it. It does not create an order, a reservation, or a payment by itself.', 'Authorised signatory', 'Chief Executive Officer', true),
  ('inspection', 'Inspection report', 'This report describes what was observed at the time of inspection. It is not a warranty and it does not change the vehicle price.', 'Prepared by', 'Chief Executive Officer', true),
  ('generic', 'Business document', NULL, 'Authorised by', 'Chief Executive Officer', true),
  ('quotation', 'Quotation', 'Quotations continue to use the existing quotation layout and the stored quotation totals.', NULL, 'Chief Executive Officer', true),
  ('invoice', 'Commercial invoice', 'Commercial invoices continue to use the existing invoice raised from an accepted quotation.', NULL, 'Chief Executive Officer', true),
  ('receipt', 'Receipt', 'A receipt exists only when a cleared payment has already been recorded against an order.', NULL, 'Chief Executive Officer', true);

COMMENT ON TABLE documents IS
  'CEO document office. Prices, invoice balances, and receipts stay on quotes, invoices, payments, and receipts.';
COMMENT ON TABLE document_versions IS
  'Immutable once issued. A correction adds a new version and keeps the previous file.';
COMMENT ON COLUMN documents.source_table IS
  'Optional pointer at an existing business row. The office table does not copy its amounts.';
