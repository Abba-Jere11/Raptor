-- Milestone 7: dated destination rates, forwarders, shipment records, checklist, 72-hour deadline.
-- Buyer-facing Journey Tracker waits for Milestone 7B. Orders and payments wait for Milestone 8.

-- ---------------------------------------------------------------------------
-- Destinations: operational notes (staff only; never published as fact)
-- ---------------------------------------------------------------------------
ALTER TABLE destinations
  ADD COLUMN methods text CHECK (methods IS NULL OR char_length(methods) <= 200),
  ADD COLUMN transit_range text CHECK (transit_range IS NULL OR char_length(transit_range) <= 120),
  ADD COLUMN documents_note text CHECK (documents_note IS NULL OR char_length(documents_note) <= 500),
  ADD COLUMN rules_confirmed_on date,
  ADD COLUMN rules_confirmed_by uuid REFERENCES staff_users (id);

CREATE OR REPLACE FUNCTION destinations_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    IF NEW.status IS DISTINCT FROM 'confirm_each_time' AND auth_role() IS DISTINCT FROM 'ceo' THEN
      RAISE EXCEPTION 'only the CEO decides whether a destination is open';
    END IF;
    IF auth_role() = 'ceo' THEN
      NEW.status_set_by := auth.uid();
      NEW.status_set_at := now();
    END IF;
    IF NEW.methods IS NOT NULL OR NEW.transit_range IS NOT NULL OR NEW.documents_note IS NOT NULL THEN
      NEW.rules_confirmed_by := auth.uid();
      NEW.rules_confirmed_on := CURRENT_DATE;
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF auth_role() IS DISTINCT FROM 'ceo' THEN
      RAISE EXCEPTION 'only the CEO decides whether a destination is open';
    END IF;
    NEW.status_set_by := auth.uid();
    NEW.status_set_at := now();
  END IF;
  IF NEW.methods IS DISTINCT FROM OLD.methods
     OR NEW.transit_range IS DISTINCT FROM OLD.transit_range
     OR NEW.documents_note IS DISTINCT FROM OLD.documents_note THEN
    NEW.rules_confirmed_by := auth.uid();
    NEW.rules_confirmed_on := CURRENT_DATE;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TABLE destination_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id uuid NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
  method text NOT NULL CHECK (char_length(trim(method)) BETWEEN 2 AND 40),
  low_cents bigint NOT NULL CHECK (low_cents >= 0),
  high_cents bigint NOT NULL CHECK (high_cents >= low_cents),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  transit_min_days integer CHECK (transit_min_days IS NULL OR transit_min_days >= 0),
  transit_max_days integer CHECK (
    transit_max_days IS NULL
    OR (transit_min_days IS NOT NULL AND transit_max_days >= transit_min_days)
  ),
  valid_from date NOT NULL,
  valid_until date CHECK (valid_until IS NULL OR valid_until >= valid_from),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 500),
  confirmed_by uuid REFERENCES staff_users (id),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX destination_rates_destination_idx ON destination_rates (destination_id, valid_from, valid_until);

CREATE OR REPLACE FUNCTION destination_rates_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.confirmed_by := auth.uid();
    NEW.confirmed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER destination_rates_guard BEFORE INSERT OR UPDATE ON destination_rates
  FOR EACH ROW EXECUTE FUNCTION destination_rates_guard();

CREATE TRIGGER destination_rates_updated_at BEFORE UPDATE ON destination_rates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER destination_rates_audit AFTER INSERT OR UPDATE OR DELETE ON destination_rates
  FOR EACH ROW EXECUTE FUNCTION audit_row();

-- Currently valid ocean-freight estimates for Open ports only. No staff names or notes.
CREATE VIEW public_destination_rates
WITH (security_barrier = true, security_invoker = false) AS
SELECT
  r.id,
  r.destination_id,
  r.method,
  r.low_cents,
  r.high_cents,
  r.currency,
  r.transit_min_days,
  r.transit_max_days,
  r.valid_from,
  r.valid_until,
  (r.confirmed_at AT TIME ZONE 'utc')::date AS confirmed_on
FROM destination_rates r
JOIN destinations d ON d.id = r.destination_id
WHERE d.status = 'open'
  AND r.valid_from <= CURRENT_DATE
  AND (r.valid_until IS NULL OR r.valid_until >= CURRENT_DATE);

COMMENT ON VIEW public_destination_rates IS
  'Dated freight estimates for Open destinations with a currently valid rate. Confirm each time and expired rates are omitted so the public page can say We will confirm.';

-- ---------------------------------------------------------------------------
-- Forwarders (names come from Raptors; none are seeded)
-- ---------------------------------------------------------------------------
CREATE TABLE forwarders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 500),
  created_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX forwarders_name ON forwarders (lower(trim(name)));

CREATE OR REPLACE FUNCTION forwarders_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER forwarders_guard BEFORE INSERT ON forwarders
  FOR EACH ROW EXECUTE FUNCTION forwarders_guard();

CREATE TRIGGER forwarders_updated_at BEFORE UPDATE ON forwarders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER forwarders_audit AFTER INSERT OR UPDATE OR DELETE ON forwarders
  FOR EACH ROW EXECUTE FUNCTION audit_row();

-- ---------------------------------------------------------------------------
-- Shipments
-- ---------------------------------------------------------------------------
CREATE TYPE shipment_stage AS ENUM (
  'preparing_documents',
  'at_port',
  'loaded',
  'at_sea',
  'arrived',
  'released'
);

CREATE TYPE shipment_document_kind AS ENUM (
  'booking',
  'bill_of_lading',
  'export_filing',
  'other'
);

CREATE SEQUENCE shipment_seq START 1;

CREATE OR REPLACE FUNCTION next_shipment_reference()
RETURNS text
LANGUAGE sql
AS $$
  SELECT 'RA-S-' || to_char(timezone('utc', now()), 'YYYY') || '-' || lpad(nextval('shipment_seq')::text, 4, '0');
$$;

CREATE TABLE shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE DEFAULT next_shipment_reference() CHECK (reference ~ '^RA-S-[0-9]{4}-[0-9]{4,}$'),
  vehicle_id uuid NOT NULL REFERENCES vehicles (id),
  destination_id uuid REFERENCES destinations (id),
  forwarder_id uuid REFERENCES forwarders (id),
  stage shipment_stage NOT NULL DEFAULT 'preparing_documents',
  method text CHECK (method IS NULL OR char_length(method) <= 40),
  booking_reference text CHECK (booking_reference IS NULL OR char_length(booking_reference) <= 80),
  bill_of_lading text CHECK (bill_of_lading IS NULL OR char_length(bill_of_lading) <= 80),
  vessel_name text CHECK (vessel_name IS NULL OR char_length(vessel_name) <= 80),
  container_number text CHECK (container_number IS NULL OR char_length(container_number) <= 40),
  itn text CHECK (itn IS NULL OR char_length(itn) <= 40),
  port_of_loading text CHECK (port_of_loading IS NULL OR char_length(port_of_loading) <= 80),
  consignee_name text CHECK (consignee_name IS NULL OR char_length(consignee_name) <= 120),
  arrival_range text CHECK (arrival_range IS NULL OR char_length(arrival_range) <= 80),
  delayed boolean NOT NULL DEFAULT false,
  delay_reason text CHECK (delay_reason IS NULL OR char_length(delay_reason) <= 200),
  vessel_cutoff_at timestamptz,
  deadline_72h_at timestamptz,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  created_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX shipments_stage_idx ON shipments (stage);
CREATE INDEX shipments_vehicle_idx ON shipments (vehicle_id);
CREATE INDEX shipments_deadline_idx ON shipments (deadline_72h_at);
CREATE INDEX shipments_activity_idx ON shipments (last_activity_at);

CREATE OR REPLACE FUNCTION shipments_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  IF NEW.vessel_cutoff_at IS NULL THEN
    NEW.deadline_72h_at := NULL;
  ELSE
    NEW.deadline_72h_at := NEW.vessel_cutoff_at - interval '72 hours';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.stage IS DISTINCT FROM OLD.stage
       OR NEW.forwarder_id IS DISTINCT FROM OLD.forwarder_id
       OR NEW.method IS DISTINCT FROM OLD.method
       OR NEW.booking_reference IS DISTINCT FROM OLD.booking_reference
       OR NEW.bill_of_lading IS DISTINCT FROM OLD.bill_of_lading
       OR NEW.vessel_name IS DISTINCT FROM OLD.vessel_name
       OR NEW.container_number IS DISTINCT FROM OLD.container_number
       OR NEW.itn IS DISTINCT FROM OLD.itn
       OR NEW.port_of_loading IS DISTINCT FROM OLD.port_of_loading
       OR NEW.consignee_name IS DISTINCT FROM OLD.consignee_name
       OR NEW.arrival_range IS DISTINCT FROM OLD.arrival_range
       OR NEW.delayed IS DISTINCT FROM OLD.delayed
       OR NEW.delay_reason IS DISTINCT FROM OLD.delay_reason
       OR NEW.vessel_cutoff_at IS DISTINCT FROM OLD.vessel_cutoff_at
       OR NEW.destination_id IS DISTINCT FROM OLD.destination_id
       OR NEW.notes IS DISTINCT FROM OLD.notes THEN
      NEW.last_activity_at := now();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER shipments_guard BEFORE INSERT OR UPDATE ON shipments
  FOR EACH ROW EXECUTE FUNCTION shipments_guard();

CREATE TRIGGER shipments_updated_at BEFORE UPDATE ON shipments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER shipments_audit AFTER INSERT OR UPDATE OR DELETE ON shipments
  FOR EACH ROW EXECUTE FUNCTION audit_row();

CREATE TABLE shipment_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES shipments (id) ON DELETE CASCADE,
  item_key text NOT NULL,
  label text NOT NULL,
  position integer NOT NULL,
  done boolean NOT NULL DEFAULT false,
  done_at timestamptz,
  done_by uuid REFERENCES staff_users (id),
  UNIQUE (shipment_id, item_key)
);

CREATE INDEX shipment_checklist_shipment_idx ON shipment_checklist_items (shipment_id, position);

CREATE OR REPLACE FUNCTION seed_shipment_checklist()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO shipment_checklist_items (shipment_id, item_key, label, position) VALUES
    (NEW.id, 'funds_cleared', 'Funds cleared', 1),
    (NEW.id, 'buyer_consignee_confirmed', 'Buyer and consignee confirmed', 2),
    (NEW.id, 'title_in_hand', 'Title in hand', 3),
    (NEW.id, 'lien_released', 'Lien released (if any)', 4),
    (NEW.id, 'forwarder_booked', 'Forwarder booked', 5),
    (NEW.id, 'export_filing_itn', 'Export filing and ITN recorded by the forwarder', 6),
    (NEW.id, 'deadline_72h', '72-hour deadline calculated from vessel cut-off', 7),
    (NEW.id, 'delivered_to_port', 'Delivered to port', 8),
    (NEW.id, 'bill_of_lading', 'Bill of lading', 9),
    (NEW.id, 'vessel', 'Vessel', 10),
    (NEW.id, 'shipped', 'Shipped', 11),
    (NEW.id, 'documents_sent', 'Documents sent', 12),
    (NEW.id, 'arrived', 'Arrived', 13),
    (NEW.id, 'released', 'Released', 14);
  RETURN NEW;
END;
$$;

CREATE TRIGGER seed_shipment_checklist AFTER INSERT ON shipments
  FOR EACH ROW EXECUTE FUNCTION seed_shipment_checklist();

CREATE OR REPLACE FUNCTION shipment_checklist_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.item_key IS DISTINCT FROM OLD.item_key
     OR NEW.label IS DISTINCT FROM OLD.label
     OR NEW.position IS DISTINCT FROM OLD.position
     OR NEW.shipment_id IS DISTINCT FROM OLD.shipment_id THEN
    RAISE EXCEPTION 'checklist items cannot be rewritten';
  END IF;
  IF NEW.done IS DISTINCT FROM OLD.done THEN
    IF NEW.done THEN
      NEW.done_at := now();
      NEW.done_by := auth.uid();
    ELSE
      NEW.done_at := NULL;
      NEW.done_by := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER shipment_checklist_guard BEFORE UPDATE ON shipment_checklist_items
  FOR EACH ROW EXECUTE FUNCTION shipment_checklist_guard();

CREATE OR REPLACE FUNCTION mark_deadline_checklist()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.vessel_cutoff_at IS NOT NULL THEN
    UPDATE shipment_checklist_items
       SET done = true
     WHERE shipment_id = NEW.id
       AND item_key = 'deadline_72h'
       AND done = false;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER mark_deadline_checklist AFTER INSERT OR UPDATE OF vessel_cutoff_at ON shipments
  FOR EACH ROW EXECUTE FUNCTION mark_deadline_checklist();

CREATE OR REPLACE FUNCTION bump_shipment_activity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  sid uuid;
BEGIN
  sid := COALESCE(NEW.shipment_id, OLD.shipment_id);
  UPDATE shipments SET last_activity_at = now() WHERE id = sid;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER shipment_checklist_activity AFTER UPDATE ON shipment_checklist_items
  FOR EACH ROW EXECUTE FUNCTION bump_shipment_activity();

CREATE TABLE shipment_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES shipments (id) ON DELETE CASCADE,
  stage shipment_stage,
  place text CHECK (place IS NULL OR char_length(place) <= 120),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  note text NOT NULL CHECK (char_length(trim(note)) BETWEEN 1 AND 500),
  delayed boolean NOT NULL DEFAULT false,
  delay_reason text CHECK (delay_reason IS NULL OR char_length(delay_reason) <= 200),
  new_arrival_range text CHECK (new_arrival_range IS NULL OR char_length(new_arrival_range) <= 80),
  created_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX shipment_updates_shipment_idx ON shipment_updates (shipment_id, created_at DESC);

CREATE OR REPLACE FUNCTION shipment_updates_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'shipment updates are not edited or deleted';
  END IF;
  IF auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER shipment_updates_guard BEFORE INSERT OR UPDATE OR DELETE ON shipment_updates
  FOR EACH ROW EXECUTE FUNCTION shipment_updates_guard();

CREATE TRIGGER shipment_updates_audit AFTER INSERT ON shipment_updates
  FOR EACH ROW EXECUTE FUNCTION audit_row();

CREATE OR REPLACE FUNCTION apply_shipment_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE shipments
     SET stage = COALESCE(NEW.stage, stage),
         delayed = CASE WHEN NEW.delayed THEN true ELSE delayed END,
         delay_reason = CASE WHEN NEW.delayed THEN NEW.delay_reason ELSE delay_reason END,
         arrival_range = COALESCE(NEW.new_arrival_range, arrival_range),
         last_activity_at = now()
   WHERE id = NEW.shipment_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER apply_shipment_update AFTER INSERT ON shipment_updates
  FOR EACH ROW EXECUTE FUNCTION apply_shipment_update();

CREATE TABLE shipment_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES shipments (id) ON DELETE CASCADE,
  kind shipment_document_kind NOT NULL DEFAULT 'other',
  label text NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  byte_size integer CHECK (byte_size IS NULL OR byte_size >= 0),
  uploaded_by uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX shipment_documents_shipment_idx ON shipment_documents (shipment_id, created_at DESC);

CREATE OR REPLACE FUNCTION shipment_documents_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL THEN
    NEW.uploaded_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER shipment_documents_guard BEFORE INSERT ON shipment_documents
  FOR EACH ROW EXECUTE FUNCTION shipment_documents_guard();

CREATE TRIGGER shipment_documents_activity AFTER INSERT OR DELETE ON shipment_documents
  FOR EACH ROW EXECUTE FUNCTION bump_shipment_activity();

CREATE TRIGGER shipment_documents_audit AFTER INSERT OR DELETE ON shipment_documents
  FOR EACH ROW EXECUTE FUNCTION audit_row();

-- Board flags. security_invoker so RLS on shipments still applies.
CREATE VIEW shipment_board
WITH (security_invoker = true) AS
SELECT
  s.*,
  CASE
    WHEN s.deadline_72h_at IS NULL THEN 'none'
    WHEN s.stage IN ('arrived', 'released') THEN 'ok'
    WHEN s.deadline_72h_at < now() THEN 'missed'
    WHEN s.deadline_72h_at <= now() + interval '3 days' THEN 'soon'
    ELSE 'ok'
  END AS deadline_flag,
  (s.stage IS DISTINCT FROM 'released' AND s.last_activity_at < now() - interval '3 days') AS stale,
  (SELECT count(*)::int FROM shipment_checklist_items i WHERE i.shipment_id = s.id AND i.done) AS checklist_done,
  (SELECT count(*)::int FROM shipment_checklist_items i WHERE i.shipment_id = s.id) AS checklist_total
FROM shipments s;

COMMENT ON VIEW shipment_board IS
  'Internal board rows. deadline_flag is none/ok/soon/missed. stale is true when there has been no activity for three days and the shipment is not released.';

-- ---------------------------------------------------------------------------
-- Storage: private shipment documents
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'shipment-documents',
  'shipment-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION storage_shipment_staff(bucket text, object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT bucket = 'shipment-documents'
    AND is_aal2()
    AND auth_role() IN ('ceo', 'administrator')
    AND (storage.foldername(object_name))[1] ~ '^[0-9a-fA-F-]{36}$';
$$;

REVOKE ALL ON FUNCTION storage_shipment_staff(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION storage_shipment_staff(text, text) TO authenticated;

CREATE POLICY shipment_docs_select ON storage.objects
  FOR SELECT TO authenticated
  USING (storage_shipment_staff(bucket_id, name));

CREATE POLICY shipment_docs_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (storage_shipment_staff(bucket_id, name));

CREATE POLICY shipment_docs_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (storage_shipment_staff(bucket_id, name))
  WITH CHECK (storage_shipment_staff(bucket_id, name));

CREATE POLICY shipment_docs_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (storage_shipment_staff(bucket_id, name));

-- ---------------------------------------------------------------------------
-- Audit policy: Administrator may read operational shipment tables, not customers
-- ---------------------------------------------------------------------------
DROP POLICY audit_select ON audit_log;
CREATE POLICY audit_select ON audit_log
  FOR SELECT USING (
    is_aal2() AND (
      auth_role() = 'ceo'
      OR (
        auth_role() = 'administrator'
        AND table_name NOT IN (
          'customers', 'enquiries', 'enquiry_events', 'quotes', 'quote_lines',
          'quote_local_charges', 'email_templates', 'notification_log'
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------
REVOKE ALL ON destination_rates, forwarders, shipments, shipment_checklist_items,
  shipment_updates, shipment_documents FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON destination_rates TO authenticated;
GRANT SELECT, INSERT, UPDATE ON forwarders TO authenticated;
GRANT SELECT, INSERT, UPDATE ON shipments TO authenticated;
GRANT SELECT, UPDATE ON shipment_checklist_items TO authenticated;
GRANT SELECT, INSERT ON shipment_updates TO authenticated;
GRANT SELECT, INSERT, DELETE ON shipment_documents TO authenticated;
GRANT SELECT ON shipment_board TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE shipment_seq TO authenticated, service_role;

GRANT SELECT ON destination_rates, forwarders, shipments, shipment_checklist_items,
  shipment_updates, shipment_documents, shipment_board TO service_role;

ALTER TABLE destination_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE forwarders ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipment_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipment_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipment_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY destination_rates_select ON destination_rates
  FOR SELECT USING (is_aal2() AND is_active_staff());
CREATE POLICY destination_rates_write ON destination_rates
  FOR ALL USING (is_aal2() AND auth_role() IN ('ceo', 'administrator'))
  WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));

CREATE POLICY forwarders_select ON forwarders
  FOR SELECT USING (is_aal2() AND is_active_staff());
CREATE POLICY forwarders_write ON forwarders
  FOR ALL USING (is_aal2() AND auth_role() IN ('ceo', 'administrator'))
  WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));

CREATE POLICY shipments_select ON shipments
  FOR SELECT USING (is_aal2() AND is_active_staff());
CREATE POLICY shipments_insert ON shipments
  FOR INSERT WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));
CREATE POLICY shipments_update ON shipments
  FOR UPDATE USING (is_aal2() AND auth_role() IN ('ceo', 'administrator'))
  WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));

CREATE POLICY shipment_checklist_select ON shipment_checklist_items
  FOR SELECT USING (is_aal2() AND is_active_staff());
CREATE POLICY shipment_checklist_update ON shipment_checklist_items
  FOR UPDATE USING (is_aal2() AND auth_role() IN ('ceo', 'administrator'))
  WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));

CREATE POLICY shipment_updates_select ON shipment_updates
  FOR SELECT USING (is_aal2() AND is_active_staff());
CREATE POLICY shipment_updates_insert ON shipment_updates
  FOR INSERT WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));

CREATE POLICY shipment_documents_select ON shipment_documents
  FOR SELECT USING (is_aal2() AND auth_role() IN ('ceo', 'administrator'));
CREATE POLICY shipment_documents_insert ON shipment_documents
  FOR INSERT WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));
CREATE POLICY shipment_documents_delete ON shipment_documents
  FOR DELETE USING (is_aal2() AND auth_role() IN ('ceo', 'administrator'));

REVOKE ALL ON public_destination_rates FROM PUBLIC;
GRANT SELECT ON public_destination_rates TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION next_shipment_reference() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION next_shipment_reference() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
