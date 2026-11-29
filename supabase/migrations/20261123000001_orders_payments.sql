-- Milestone 8: orders, invoices, payments, receipts, reservations and payment gating.
-- Money is integer cents USD. Payments are insert-only and require the bank-confirmation tick.
-- Bank details live on site_settings and are never added to public_site_settings.

CREATE TYPE order_status AS ENUM (
  'awaiting_deposit',
  'deposit_received',
  'paid_in_full',
  'preparing_documents',
  'export_in_progress',
  'shipped',
  'arrived',
  'closed',
  'cancelled'
);

CREATE TYPE invoice_doc_status AS ENUM ('draft', 'previewed', 'sent');

CREATE TYPE payment_kind AS ENUM ('deposit', 'part_payment', 'balance', 'refund', 'write_off');

CREATE TYPE reservation_status AS ENUM ('active', 'released');

CREATE TYPE order_override_step AS ENUM ('buy_vehicle', 'book_shipping', 'release_documents');

ALTER TABLE quotes DROP CONSTRAINT IF EXISTS quotes_invoice_status_check;
ALTER TABLE quotes ADD CONSTRAINT quotes_invoice_status_check
  CHECK (invoice_status IS NULL OR invoice_status IN ('to_prepare', 'issued'));

ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS bank_name text CHECK (bank_name IS NULL OR char_length(trim(bank_name)) BETWEEN 2 AND 120),
  ADD COLUMN IF NOT EXISTS account_name text CHECK (account_name IS NULL OR char_length(trim(account_name)) BETWEEN 2 AND 120),
  ADD COLUMN IF NOT EXISTS account_number text CHECK (account_number IS NULL OR char_length(trim(account_number)) BETWEEN 4 AND 40),
  ADD COLUMN IF NOT EXISTS routing text CHECK (routing IS NULL OR char_length(trim(routing)) BETWEEN 4 AND 40),
  ADD COLUMN IF NOT EXISTS swift text CHECK (swift IS NULL OR char_length(trim(swift)) BETWEEN 8 AND 11),
  ADD COLUMN IF NOT EXISTS bank_address text CHECK (bank_address IS NULL OR char_length(bank_address) <= 300),
  ADD COLUMN IF NOT EXISTS wire_notes text CHECK (wire_notes IS NULL OR char_length(wire_notes) <= 500),
  ADD COLUMN IF NOT EXISTS default_deposit_cents bigint CHECK (default_deposit_cents IS NULL OR default_deposit_cents >= 0);

CREATE OR REPLACE FUNCTION site_settings_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.bank_name IS DISTINCT FROM OLD.bank_name
     OR NEW.account_name IS DISTINCT FROM OLD.account_name
     OR NEW.account_number IS DISTINCT FROM OLD.account_number
     OR NEW.routing IS DISTINCT FROM OLD.routing
     OR NEW.swift IS DISTINCT FROM OLD.swift
     OR NEW.bank_address IS DISTINCT FROM OLD.bank_address
     OR NEW.wire_notes IS DISTINCT FROM OLD.wire_notes
     OR NEW.default_deposit_cents IS DISTINCT FROM OLD.default_deposit_cents THEN
    IF auth.uid() IS NOT NULL AND auth_role() IS DISTINCT FROM 'ceo' THEN
      RAISE EXCEPTION 'only the CEO sets bank details for invoices';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS site_settings_guard ON site_settings;
CREATE TRIGGER site_settings_guard BEFORE UPDATE ON site_settings
  FOR EACH ROW EXECUTE FUNCTION site_settings_guard();

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text UNIQUE,
  quote_id uuid NOT NULL UNIQUE REFERENCES quotes (id),
  customer_id uuid NOT NULL REFERENCES customers (id),
  vehicle_id uuid NOT NULL REFERENCES vehicles (id),
  destination_id uuid REFERENCES destinations (id),
  status order_status NOT NULL DEFAULT 'awaiting_deposit',
  total_cents bigint NOT NULL CHECK (total_cents >= 0),
  deposit_cents bigint NOT NULL DEFAULT 0 CHECK (deposit_cents >= 0),
  paid_cents bigint NOT NULL DEFAULT 0 CHECK (paid_cents >= 0),
  balance_cents bigint GENERATED ALWAYS AS (total_cents - paid_cents) STORED,
  payment_ref text UNIQUE,
  reservation_release_on date,
  cancelled_at timestamptz,
  cancelled_reason text CHECK (cancelled_reason IS NULL OR char_length(cancelled_reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (deposit_cents <= total_cents),
  CHECK (paid_cents <= total_cents)
);

CREATE INDEX orders_vehicle_idx ON orders (vehicle_id);
CREATE INDEX orders_customer_idx ON orders (customer_id);
CREATE INDEX orders_status_idx ON orders (status);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id),
  supersedes_id uuid REFERENCES invoices (id),
  number text UNIQUE,
  status invoice_doc_status NOT NULL DEFAULT 'draft',
  total_cents bigint NOT NULL CHECK (total_cents >= 0),
  deposit_cents bigint NOT NULL DEFAULT 0 CHECK (deposit_cents >= 0),
  deposit_due date,
  payment_ref text,
  not_included text NOT NULL DEFAULT '',
  customer_note text,
  shipping_method text CHECK (shipping_method IS NULL OR shipping_method IN ('container', 'roro')),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  revision integer NOT NULL DEFAULT 1,
  previewed_revision integer,
  pdf_path text,
  sent_at timestamptz,
  sent_by uuid REFERENCES staff_users (id),
  sent_to text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (deposit_cents <= total_cents)
);

CREATE INDEX invoices_order_idx ON invoices (order_id, created_at DESC);

CREATE TABLE invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  kind quote_line_kind NOT NULL,
  label text NOT NULL,
  amount_cents bigint NOT NULL,
  currency text NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  position integer NOT NULL DEFAULT 0
);

CREATE INDEX invoice_lines_invoice_idx ON invoice_lines (invoice_id, position);

CREATE TABLE invoice_local_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  label text NOT NULL,
  estimate_cents bigint,
  currency text NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  note text,
  position integer NOT NULL DEFAULT 0
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id),
  invoice_id uuid NOT NULL REFERENCES invoices (id),
  kind payment_kind NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  received_on date NOT NULL,
  bank_reference text NOT NULL CHECK (char_length(trim(bank_reference)) BETWEEN 1 AND 80),
  funds_cleared_in_bank boolean NOT NULL CHECK (funds_cleared_in_bank),
  recorded_by uuid NOT NULL REFERENCES staff_users (id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  corrects_id uuid REFERENCES payments (id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payments_order_idx ON payments (order_id, recorded_at);

CREATE TABLE receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text UNIQUE,
  payment_id uuid NOT NULL UNIQUE REFERENCES payments (id),
  order_id uuid NOT NULL REFERENCES orders (id),
  amount_cents bigint NOT NULL,
  paid_to_date_cents bigint NOT NULL,
  balance_cents bigint NOT NULL,
  paid_in_full boolean NOT NULL,
  pdf_path text,
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_to text
);

CREATE INDEX receipts_order_idx ON receipts (order_id, issued_at);

CREATE TABLE reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles (id),
  order_id uuid NOT NULL REFERENCES orders (id),
  status reservation_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  released_reason text,
  released_by uuid REFERENCES staff_users (id)
);

CREATE UNIQUE INDEX reservations_one_active ON reservations (vehicle_id) WHERE status = 'active';
CREATE INDEX reservations_order_idx ON reservations (order_id);

CREATE TABLE order_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders (id),
  step order_override_step NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 8 AND 500),
  recorded_by uuid NOT NULL REFERENCES staff_users (id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, step)
);

ALTER TABLE shipments ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES orders (id);
CREATE INDEX IF NOT EXISTS shipments_order_idx ON shipments (order_id);

ALTER TABLE notification_log ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES orders (id);

CREATE OR REPLACE FUNCTION can_money()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT is_aal2() AND auth_role() IN ('ceo', 'finance');
$$;

CREATE OR REPLACE FUNCTION can_order_read()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT is_aal2() AND auth_role() IN ('ceo', 'sales', 'finance');
$$;

CREATE OR REPLACE FUNCTION wire_settings_ready()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT bank_name IS NOT NULL AND char_length(trim(bank_name)) > 0
     AND account_name IS NOT NULL AND char_length(trim(account_name)) > 0
     AND account_number IS NOT NULL AND char_length(trim(account_number)) > 0
  FROM site_settings WHERE singleton;
$$;

CREATE OR REPLACE FUNCTION order_allows_step(p_order_id uuid, p_step order_override_step)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  o orders;
BEGIN
  IF p_order_id IS NULL THEN
    RETURN true;
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF o.status IN ('paid_in_full', 'preparing_documents', 'export_in_progress', 'shipped', 'arrived', 'closed') THEN
    RETURN true;
  END IF;
  RETURN EXISTS (SELECT 1 FROM order_overrides WHERE order_id = p_order_id AND step = p_step);
END;
$$;

CREATE OR REPLACE FUNCTION orders_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('raptors.order_fn', true) = 'on' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'use the order functions';
END;
$$;

CREATE TRIGGER orders_guard BEFORE INSERT OR UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION orders_guard();
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION invoices_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('raptors.order_fn', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    RAISE EXCEPTION 'use the invoice functions';
  END IF;
  IF OLD.status = 'sent' THEN
    RAISE EXCEPTION 'a sent invoice is never edited; make a new version';
  END IF;
  RAISE EXCEPTION 'use the invoice functions';
END;
$$;

CREATE TRIGGER invoices_guard BEFORE INSERT OR UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION invoices_guard();
CREATE TRIGGER invoices_updated_at BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION invoice_lines_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('raptors.order_fn', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'invoice lines are a snapshot and cannot be edited here';
END;
$$;

CREATE TRIGGER invoice_lines_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice_lines
  FOR EACH ROW EXECUTE FUNCTION invoice_lines_guard();
CREATE TRIGGER invoice_local_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice_local_charges
  FOR EACH ROW EXECUTE FUNCTION invoice_lines_guard();

CREATE OR REPLACE FUNCTION payments_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'payments cannot be updated or deleted';
END;
$$;

CREATE TRIGGER payments_immutable BEFORE UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION payments_immutable();

CREATE OR REPLACE FUNCTION receipts_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'receipts cannot be deleted';
  END IF;
  IF current_setting('raptors.order_fn', true) = 'on' AND OLD.pdf_path IS NULL AND NEW.pdf_path IS NOT NULL
     AND NEW.number IS NOT DISTINCT FROM OLD.number
     AND NEW.payment_id IS NOT DISTINCT FROM OLD.payment_id THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'receipts cannot be updated or deleted';
END;
$$;

CREATE TRIGGER receipts_immutable BEFORE UPDATE OR DELETE ON receipts
  FOR EACH ROW EXECUTE FUNCTION receipts_immutable();

CREATE OR REPLACE FUNCTION vehicles_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  allow text;
BEGIN
  allow := current_setting('raptors.allow_consequential_edit', true);

  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'draft' THEN
      RAISE EXCEPTION 'new vehicles must start as draft';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status IN ('reserved', 'sold') AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF current_setting('raptors.order_fn', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'reserved and sold are set only by a confirmed payment';
    END IF;
    RETURN NEW;
  END IF;

  IF current_setting('raptors.order_fn', true) = 'on' AND NEW.status IN ('available', 'reserved')
     AND OLD.status IN ('reserved', 'sold') THEN
    RETURN NEW;
  END IF;

  IF allow = 'on' THEN
    RETURN NEW;
  END IF;

  IF OLD.status IS NOT DISTINCT FROM NEW.status THEN
    IF OLD.status IN ('approved', 'available') THEN
      IF NEW.price_cents IS DISTINCT FROM OLD.price_cents
         OR NEW.vin IS DISTINCT FROM OLD.vin
         OR NEW.year IS DISTINCT FROM OLD.year
         OR NEW.make IS DISTINCT FROM OLD.make
         OR NEW.model IS DISTINCT FROM OLD.model THEN
        RAISE EXCEPTION 'consequential fields require a CEO approval request';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = 'approved' THEN
    RAISE EXCEPTION 'use approve_vehicle()';
  END IF;

  IF NEW.status = 'available' AND OLD.status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'only an approved vehicle can be marked available';
  END IF;

  IF NEW.status = 'submitted' AND OLD.status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'only a draft can be submitted';
  END IF;

  IF NEW.status = 'draft' AND OLD.status IS DISTINCT FROM 'submitted' THEN
    RAISE EXCEPTION 'only a submitted vehicle can be returned to draft';
  END IF;

  IF NEW.status = 'withdrawn' THEN
    IF NEW.withdrawn_reason IS NULL OR length(trim(NEW.withdrawn_reason)) = 0 THEN
      RAISE EXCEPTION 'withdrawal needs a reason';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION shipments_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  linked uuid;
  booking boolean := false;
BEGIN
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  IF NEW.order_id IS NULL AND NEW.vehicle_id IS NOT NULL THEN
    SELECT id INTO NEW.order_id
      FROM orders
     WHERE vehicle_id = NEW.vehicle_id AND status IS DISTINCT FROM 'cancelled'
     ORDER BY created_at DESC
     LIMIT 1;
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

  linked := NEW.order_id;
  IF linked IS NOT NULL AND current_setting('raptors.order_fn', true) IS DISTINCT FROM 'on' THEN
    IF TG_OP = 'INSERT' THEN
      booking := NEW.booking_reference IS NOT NULL
        OR NEW.forwarder_id IS NOT NULL
        OR NEW.method IS NOT NULL
        OR NEW.bill_of_lading IS NOT NULL
        OR NEW.stage IS DISTINCT FROM 'preparing_documents';
    ELSE
      booking := (NEW.booking_reference IS DISTINCT FROM OLD.booking_reference AND NEW.booking_reference IS NOT NULL)
        OR (NEW.forwarder_id IS DISTINCT FROM OLD.forwarder_id AND NEW.forwarder_id IS NOT NULL)
        OR (NEW.method IS DISTINCT FROM OLD.method AND NEW.method IS NOT NULL)
        OR (NEW.bill_of_lading IS DISTINCT FROM OLD.bill_of_lading AND NEW.bill_of_lading IS NOT NULL)
        OR (NEW.vessel_name IS DISTINCT FROM OLD.vessel_name AND NEW.vessel_name IS NOT NULL)
        OR (NEW.container_number IS DISTINCT FROM OLD.container_number AND NEW.container_number IS NOT NULL)
        OR (NEW.itn IS DISTINCT FROM OLD.itn AND NEW.itn IS NOT NULL)
        OR (NEW.stage IS DISTINCT FROM OLD.stage AND NEW.stage IS DISTINCT FROM 'preparing_documents');
    END IF;
    IF booking AND NOT order_allows_step(linked, 'book_shipping') THEN
      RAISE EXCEPTION 'booking shipping waits until the order is paid in full, unless the CEO records an override';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION shipment_checklist_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  oid uuid;
BEGIN
  IF NEW.item_key IS DISTINCT FROM OLD.item_key
     OR NEW.label IS DISTINCT FROM OLD.label
     OR NEW.position IS DISTINCT FROM OLD.position
     OR NEW.shipment_id IS DISTINCT FROM OLD.shipment_id THEN
    RAISE EXCEPTION 'checklist items cannot be rewritten';
  END IF;
  IF NEW.done IS DISTINCT FROM OLD.done THEN
    IF NEW.done AND NEW.item_key IN ('funds_cleared', 'forwarder_booked') THEN
      SELECT order_id INTO oid FROM shipments WHERE id = NEW.shipment_id;
      IF oid IS NOT NULL AND NOT order_allows_step(oid, 'book_shipping') THEN
        RAISE EXCEPTION 'funds cleared and booking wait until the order is paid in full, unless the CEO records an override';
      END IF;
    END IF;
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

CREATE OR REPLACE FUNCTION record_quote_acceptance(p_id uuid, p_method acceptance_method, p_accepted_on date, p_note text)
RETURNS quotes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  q quotes;
  o orders;
  inv invoices;
  total bigint;
  deposit bigint;
  line quote_lines;
  local quote_local_charges;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO records an acceptance';
  END IF;
  SELECT * INTO q FROM quotes WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR q.status IS DISTINCT FROM 'sent' THEN
    RAISE EXCEPTION 'only a sent quotation can be accepted';
  END IF;
  IF p_method IS NULL OR p_accepted_on IS NULL THEN
    RAISE EXCEPTION 'record how and when the customer accepted';
  END IF;
  IF p_accepted_on > current_date THEN
    RAISE EXCEPTION 'the acceptance date cannot be in the future';
  END IF;
  IF p_accepted_on > q.valid_until OR q.valid_until < current_date THEN
    RAISE EXCEPTION 'an expired quotation cannot become an invoice';
  END IF;
  IF EXISTS (SELECT 1 FROM orders WHERE quote_id = p_id) THEN
    RAISE EXCEPTION 'this quotation already has an order';
  END IF;
  IF EXISTS (SELECT 1 FROM orders WHERE vehicle_id = q.vehicle_id AND status IS DISTINCT FROM 'cancelled') THEN
    RAISE EXCEPTION 'this vehicle already has an open order';
  END IF;
  total := quote_total_cents(p_id);
  IF total <= 0 THEN
    RAISE EXCEPTION 'a quotation with no total cannot become an order';
  END IF;
  SELECT LEAST(coalesce(default_deposit_cents, 0), total) INTO deposit FROM site_settings WHERE singleton;

  PERFORM set_config('raptors.quote_fn', 'on', true);
  UPDATE quotes
    SET status = 'accepted', accepted_on = p_accepted_on, accepted_by = auth.uid(), acceptance_method = p_method,
        acceptance_note = nullif(trim(coalesce(p_note, '')), ''), invoice_status = 'to_prepare'
    WHERE id = p_id
    RETURNING * INTO q;
  PERFORM set_config('raptors.quote_fn', 'off', true);

  PERFORM set_config('raptors.order_fn', 'on', true);
  INSERT INTO orders (reference, quote_id, customer_id, vehicle_id, destination_id, status, total_cents, deposit_cents, paid_cents)
  VALUES (next_document_number('O'), p_id, q.customer_id, q.vehicle_id, q.destination_id, 'awaiting_deposit', total, deposit, 0)
  RETURNING * INTO o;

  INSERT INTO invoices (
    order_id, status, total_cents, deposit_cents, not_included, customer_note, shipping_method
  ) VALUES (
    o.id, 'draft', total, deposit, q.not_included, q.customer_note, q.shipping_method
  ) RETURNING * INTO inv;

  FOR line IN SELECT * FROM quote_lines WHERE quote_id = p_id ORDER BY position, kind LOOP
    INSERT INTO invoice_lines (invoice_id, kind, label, amount_cents, currency, position)
    VALUES (inv.id, line.kind, line.label, line.amount_cents, line.currency, line.position);
  END LOOP;
  FOR local IN SELECT * FROM quote_local_charges WHERE quote_id = p_id ORDER BY position LOOP
    INSERT INTO invoice_local_charges (invoice_id, label, estimate_cents, currency, note, position)
    VALUES (inv.id, local.label, local.estimate_cents, local.currency, local.note, local.position);
  END LOOP;
  PERFORM set_config('raptors.order_fn', 'off', true);

  IF q.enquiry_id IS NOT NULL THEN
    UPDATE enquiries SET status = 'won' WHERE id = q.enquiry_id;
    INSERT INTO enquiry_events (enquiry_id, kind, note, actor_id)
    VALUES (q.enquiry_id, 'quote', 'Acceptance of ' || q.number || ' recorded; order ' || o.reference, auth.uid());
  END IF;
  RETURN q;
END;
$$;

CREATE OR REPLACE FUNCTION save_invoice(p_id uuid, p_deposit_cents bigint, p_deposit_due date, p_notes text)
RETURNS invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv invoices;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO prepares invoices';
  END IF;
  SELECT * INTO inv FROM invoices WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR inv.status NOT IN ('draft', 'previewed') THEN
    RAISE EXCEPTION 'only a draft invoice can be saved';
  END IF;
  IF p_deposit_cents IS NULL OR p_deposit_cents < 0 OR p_deposit_cents > inv.total_cents THEN
    RAISE EXCEPTION 'the deposit cannot be more than the invoice total';
  END IF;
  PERFORM set_config('raptors.order_fn', 'on', true);
  UPDATE invoices
    SET deposit_cents = p_deposit_cents,
        deposit_due = CASE WHEN p_deposit_cents = 0 THEN NULL ELSE p_deposit_due END,
        notes = nullif(trim(coalesce(p_notes, '')), ''),
        status = 'draft',
        revision = CASE WHEN inv.status = 'previewed' THEN inv.revision + 1 ELSE inv.revision END
    WHERE id = p_id
    RETURNING * INTO inv;
  UPDATE orders SET deposit_cents = p_deposit_cents WHERE id = inv.order_id;
  PERFORM set_config('raptors.order_fn', 'off', true);
  RETURN inv;
END;
$$;

CREATE OR REPLACE FUNCTION preview_invoice(p_id uuid)
RETURNS invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv invoices;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO previews invoices';
  END IF;
  SELECT * INTO inv FROM invoices WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR inv.status NOT IN ('draft', 'previewed') THEN
    RAISE EXCEPTION 'only a draft invoice can be previewed';
  END IF;
  IF NOT wire_settings_ready() THEN
    RAISE EXCEPTION 'fill the bank details in Website content before you preview or send an invoice';
  END IF;
  PERFORM set_config('raptors.order_fn', 'on', true);
  UPDATE invoices SET status = 'previewed', previewed_revision = revision WHERE id = p_id RETURNING * INTO inv;
  PERFORM set_config('raptors.order_fn', 'off', true);
  RETURN inv;
END;
$$;

CREATE OR REPLACE FUNCTION send_invoice(p_id uuid)
RETURNS invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv invoices;
  o orders;
  to_email text;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO sends invoices';
  END IF;
  SELECT * INTO inv FROM invoices WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR inv.status IS DISTINCT FROM 'previewed' OR inv.previewed_revision IS DISTINCT FROM inv.revision THEN
    RAISE EXCEPTION 'preview the current version before sending';
  END IF;
  IF NOT wire_settings_ready() THEN
    RAISE EXCEPTION 'fill the bank details in Website content before any invoice is sent';
  END IF;
  SELECT * INTO o FROM orders WHERE id = inv.order_id FOR UPDATE;
  SELECT email INTO to_email FROM customers WHERE id = o.customer_id;
  PERFORM set_config('raptors.order_fn', 'on', true);
  PERFORM set_config('raptors.quote_fn', 'on', true);
  UPDATE invoices
    SET status = 'sent',
        number = next_document_number('INV'),
        payment_ref = next_document_number('RAG'),
        sent_at = now(),
        sent_by = auth.uid(),
        sent_to = to_email
    WHERE id = p_id
    RETURNING * INTO inv;
  UPDATE orders SET payment_ref = inv.payment_ref, deposit_cents = inv.deposit_cents WHERE id = o.id;
  UPDATE quotes SET invoice_status = 'issued' WHERE id = o.quote_id;
  PERFORM set_config('raptors.quote_fn', 'off', true);
  PERFORM set_config('raptors.order_fn', 'off', true);
  RETURN inv;
END;
$$;

CREATE OR REPLACE FUNCTION attach_invoice_pdf(p_id uuid, p_path text)
RETURNS invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv invoices;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  PERFORM set_config('raptors.order_fn', 'on', true);
  UPDATE invoices SET pdf_path = p_path
    WHERE id = p_id AND pdf_path IS NULL AND status = 'sent'
    RETURNING * INTO inv;
  PERFORM set_config('raptors.order_fn', 'off', true);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the PDF is stored once, after sending';
  END IF;
  RETURN inv;
END;
$$;

CREATE OR REPLACE FUNCTION new_invoice_version(p_id uuid)
RETURNS invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old invoices;
  inv invoices;
  line invoice_lines;
  local invoice_local_charges;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO issues a corrected invoice';
  END IF;
  SELECT * INTO old FROM invoices WHERE id = p_id;
  IF NOT FOUND OR old.status IS DISTINCT FROM 'sent' THEN
    RAISE EXCEPTION 'only a sent invoice can be replaced';
  END IF;
  PERFORM set_config('raptors.order_fn', 'on', true);
  INSERT INTO invoices (
    order_id, supersedes_id, status, total_cents, deposit_cents, deposit_due,
    not_included, customer_note, shipping_method, notes, revision
  ) VALUES (
    old.order_id, old.id, 'draft', old.total_cents, old.deposit_cents, old.deposit_due,
    old.not_included, old.customer_note, old.shipping_method, old.notes, 1
  ) RETURNING * INTO inv;
  FOR line IN SELECT * FROM invoice_lines WHERE invoice_id = old.id ORDER BY position LOOP
    INSERT INTO invoice_lines (invoice_id, kind, label, amount_cents, currency, position)
    VALUES (inv.id, line.kind, line.label, line.amount_cents, line.currency, line.position);
  END LOOP;
  FOR local IN SELECT * FROM invoice_local_charges WHERE invoice_id = old.id ORDER BY position LOOP
    INSERT INTO invoice_local_charges (invoice_id, label, estimate_cents, currency, note, position)
    VALUES (inv.id, local.label, local.estimate_cents, local.currency, local.note, local.position);
  END LOOP;
  PERFORM set_config('raptors.order_fn', 'off', true);
  RETURN inv;
END;
$$;

CREATE OR REPLACE FUNCTION apply_payment_effects(p_order_id uuid)
RETURNS orders
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  o orders;
  incoming bigint;
  outgoing bigint;
  paid bigint;
  v vehicles;
  next_status order_status;
BEGIN
  SELECT * INTO o FROM orders WHERE id = p_order_id FOR UPDATE;
  SELECT coalesce(sum(amount_cents), 0) INTO incoming
    FROM payments WHERE order_id = p_order_id AND kind IN ('deposit', 'part_payment', 'balance');
  SELECT coalesce(sum(amount_cents), 0) INTO outgoing
    FROM payments WHERE order_id = p_order_id AND kind IN ('refund', 'write_off');
  paid := incoming - outgoing;
  IF paid < 0 THEN
    RAISE EXCEPTION 'paid to date cannot be negative';
  END IF;
  IF paid > o.total_cents THEN
    RAISE EXCEPTION 'paid to date cannot exceed the order total';
  END IF;
  next_status := o.status;
  IF o.status IS DISTINCT FROM 'cancelled' THEN
    IF paid >= o.total_cents THEN
      IF o.status IN ('awaiting_deposit', 'deposit_received', 'paid_in_full') THEN
        next_status := 'paid_in_full';
      END IF;
    ELSIF o.deposit_cents > 0 AND paid >= o.deposit_cents THEN
      IF o.status IN ('awaiting_deposit', 'deposit_received') THEN
        next_status := 'deposit_received';
      END IF;
    ELSIF o.status IN ('awaiting_deposit', 'deposit_received', 'paid_in_full') THEN
      next_status := 'awaiting_deposit';
    END IF;
  END IF;
  UPDATE orders SET paid_cents = paid, status = next_status WHERE id = p_order_id RETURNING * INTO o;

  SELECT * INTO v FROM vehicles WHERE id = o.vehicle_id FOR UPDATE;
  IF paid > 0 AND o.status IS DISTINCT FROM 'cancelled' THEN
    IF NOT EXISTS (SELECT 1 FROM reservations WHERE vehicle_id = o.vehicle_id AND status = 'active') THEN
      INSERT INTO reservations (vehicle_id, order_id, status) VALUES (o.vehicle_id, o.id, 'active');
    END IF;
    IF paid >= o.total_cents THEN
      IF v.status IS DISTINCT FROM 'sold' THEN
        UPDATE vehicles SET status = 'sold' WHERE id = v.id;
      END IF;
    ELSIF v.status IS DISTINCT FROM 'reserved' AND v.status IS DISTINCT FROM 'sold' THEN
      UPDATE vehicles SET status = 'reserved' WHERE id = v.id;
    ELSIF v.status = 'sold' AND paid < o.total_cents THEN
      UPDATE vehicles SET status = 'reserved' WHERE id = v.id;
    END IF;
  ELSIF paid = 0 AND o.status IS DISTINCT FROM 'cancelled' THEN
    UPDATE reservations
      SET status = 'released', released_at = now(), released_reason = 'No funds remaining', released_by = auth.uid()
      WHERE order_id = o.id AND status = 'active';
    IF v.status IN ('reserved', 'sold') THEN
      UPDATE vehicles SET status = 'available' WHERE id = v.id;
    END IF;
  END IF;
  RETURN o;
END;
$$;

CREATE OR REPLACE FUNCTION record_payment(
  p_order_id uuid,
  p_amount_cents bigint,
  p_received_on date,
  p_kind payment_kind,
  p_bank_reference text,
  p_funds_cleared_in_bank boolean
)
RETURNS receipts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  o orders;
  inv invoices;
  pay payments;
  rec receipts;
  to_email text;
  remaining bigint;
BEGIN
  IF NOT can_money() THEN
    RAISE EXCEPTION 'only the CEO or Finance records a payment';
  END IF;
  IF p_funds_cleared_in_bank IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'tick that you have seen this money arrive in the Raptors bank account';
  END IF;
  IF p_kind NOT IN ('deposit', 'part_payment', 'balance') THEN
    RAISE EXCEPTION 'use an approval for a refund or write-off';
  END IF;
  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'enter an amount greater than zero';
  END IF;
  IF p_received_on IS NULL OR p_received_on > current_date THEN
    RAISE EXCEPTION 'the date received cannot be in the future';
  END IF;
  IF p_bank_reference IS NULL OR length(trim(p_bank_reference)) = 0 THEN
    RAISE EXCEPTION 'record the bank reference';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR o.status = 'cancelled' THEN
    RAISE EXCEPTION 'this order cannot take a payment';
  END IF;
  SELECT * INTO inv FROM invoices
    WHERE order_id = p_order_id AND status = 'sent'
    ORDER BY sent_at DESC NULLS LAST
    LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'send the invoice before recording a payment';
  END IF;
  remaining := o.total_cents - o.paid_cents;
  IF p_amount_cents > remaining THEN
    RAISE EXCEPTION 'this amount is more than the balance outstanding';
  END IF;
  IF p_kind = 'deposit' THEN
    IF o.deposit_cents = 0 THEN
      RAISE EXCEPTION 'this invoice is pay in full; record a balance payment';
    END IF;
    IF o.paid_cents >= o.deposit_cents THEN
      RAISE EXCEPTION 'the deposit is already recorded';
    END IF;
    IF p_amount_cents > (o.deposit_cents - o.paid_cents) THEN
      RAISE EXCEPTION 'this amount is more than the remaining deposit';
    END IF;
  ELSIF p_kind = 'balance' THEN
    IF p_amount_cents IS DISTINCT FROM remaining THEN
      RAISE EXCEPTION 'a balance payment must clear the amount still owed';
    END IF;
  END IF;

  PERFORM set_config('raptors.order_fn', 'on', true);
  INSERT INTO payments (
    order_id, invoice_id, kind, amount_cents, received_on, bank_reference, funds_cleared_in_bank, recorded_by
  ) VALUES (
    o.id, inv.id, p_kind, p_amount_cents, p_received_on, trim(p_bank_reference), true, auth.uid()
  ) RETURNING * INTO pay;

  o := apply_payment_effects(o.id);
  SELECT email INTO to_email FROM customers WHERE id = o.customer_id;

  INSERT INTO receipts (
    number, payment_id, order_id, amount_cents, paid_to_date_cents, balance_cents, paid_in_full, issued_to
  ) VALUES (
    next_document_number('REC'), pay.id, o.id, pay.amount_cents, o.paid_cents, o.balance_cents,
    o.paid_cents >= o.total_cents, to_email
  ) RETURNING * INTO rec;
  PERFORM set_config('raptors.order_fn', 'off', true);
  RETURN rec;
END;
$$;

CREATE OR REPLACE FUNCTION attach_receipt_pdf(p_id uuid, p_path text)
RETURNS receipts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec receipts;
BEGIN
  IF NOT can_money() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  PERFORM set_config('raptors.order_fn', 'on', true);
  UPDATE receipts SET pdf_path = p_path
    WHERE id = p_id AND pdf_path IS NULL
    RETURNING * INTO rec;
  PERFORM set_config('raptors.order_fn', 'off', true);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the receipt PDF is stored once';
  END IF;
  RETURN rec;
END;
$$;

CREATE OR REPLACE FUNCTION record_order_override(p_order_id uuid, p_step order_override_step, p_reason text)
RETURNS order_overrides
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row order_overrides;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO records an override';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 8 THEN
    RAISE EXCEPTION 'record why this gated step is starting early';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM orders WHERE id = p_order_id AND status IS DISTINCT FROM 'cancelled') THEN
    RAISE EXCEPTION 'order not found';
  END IF;
  INSERT INTO order_overrides (order_id, step, reason, recorded_by)
  VALUES (p_order_id, p_step, trim(p_reason), auth.uid())
  ON CONFLICT (order_id, step) DO UPDATE
    SET reason = excluded.reason, recorded_by = excluded.recorded_by, recorded_at = now()
  RETURNING * INTO row;
  RETURN row;
END;
$$;

CREATE OR REPLACE FUNCTION request_money_approval(
  p_type approval_type,
  p_order_id uuid,
  p_summary text,
  p_payload jsonb
)
RETURNS approval_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  o orders;
  req approval_requests;
BEGIN
  IF NOT can_money() THEN
    RAISE EXCEPTION 'only the CEO or Finance can request this';
  END IF;
  IF p_type NOT IN ('refund', 'write_off', 'status_override') THEN
    RAISE EXCEPTION 'unsupported approval type';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order not found';
  END IF;
  INSERT INTO approval_requests (type, status, vehicle_id, summary, payload, requested_by)
  VALUES (
    p_type,
    'pending',
    o.vehicle_id,
    coalesce(nullif(trim(p_summary), ''), p_type::text || ' for ' || o.reference),
    coalesce(p_payload, '{}'::jsonb) || jsonb_build_object('order_id', p_order_id),
    auth.uid()
  )
  RETURNING * INTO req;
  RETURN req;
END;
$$;

CREATE OR REPLACE FUNCTION approve_money_approval(p_id uuid)
RETURNS approval_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  req approval_requests;
  o orders;
  oid uuid;
  amount bigint;
  kind payment_kind;
  step order_override_step;
  reason text;
  inv invoices;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO approves refunds, write-offs and overrides';
  END IF;
  SELECT * INTO req FROM approval_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR req.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'this request is not waiting';
  END IF;
  IF req.type NOT IN ('refund', 'write_off', 'status_override') THEN
    RAISE EXCEPTION 'use the matching approval function';
  END IF;
  oid := (req.payload ->> 'order_id')::uuid;
  SELECT * INTO o FROM orders WHERE id = oid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order not found';
  END IF;

  PERFORM set_config('raptors.order_fn', 'on', true);
  IF req.type IN ('refund', 'write_off') THEN
    amount := (req.payload ->> 'amount_cents')::bigint;
    IF amount IS NULL OR amount <= 0 OR amount > o.paid_cents THEN
      RAISE EXCEPTION 'the refund or write-off cannot exceed paid to date';
    END IF;
    kind := req.type::text::payment_kind;
    SELECT * INTO inv FROM invoices WHERE order_id = o.id AND status = 'sent' ORDER BY sent_at DESC LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'no sent invoice to attach this correction to';
    END IF;
    INSERT INTO payments (
      order_id, invoice_id, kind, amount_cents, received_on, bank_reference,
      funds_cleared_in_bank, recorded_by, corrects_id
    ) VALUES (
      o.id, inv.id, kind, amount, current_date,
      coalesce(nullif(req.payload ->> 'bank_reference', ''), req.type::text),
      true, auth.uid(), nullif(req.payload ->> 'payment_id', '')::uuid
    );
    o := apply_payment_effects(o.id);
  ELSE
    step := (req.payload ->> 'step')::order_override_step;
    reason := coalesce(nullif(req.payload ->> 'reason', ''), req.summary);
    INSERT INTO order_overrides (order_id, step, reason, recorded_by)
    VALUES (o.id, step, reason, auth.uid())
    ON CONFLICT (order_id, step) DO UPDATE
      SET reason = excluded.reason, recorded_by = excluded.recorded_by, recorded_at = now();
  END IF;
  PERFORM set_config('raptors.order_fn', 'off', true);

  UPDATE approval_requests
    SET status = 'approved', decided_by = auth.uid(), decided_at = now()
    WHERE id = p_id
    RETURNING * INTO req;
  RETURN req;
END;
$$;

CREATE OR REPLACE FUNCTION cancel_order(p_id uuid, p_reason text)
RETURNS orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  o orders;
  v vehicles;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO cancels an order';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 8 THEN
    RAISE EXCEPTION 'record why the order is cancelled';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR o.status = 'cancelled' THEN
    RAISE EXCEPTION 'order not found';
  END IF;
  PERFORM set_config('raptors.order_fn', 'on', true);
  UPDATE orders
    SET status = 'cancelled', cancelled_at = now(), cancelled_reason = trim(p_reason)
    WHERE id = p_id
    RETURNING * INTO o;
  UPDATE reservations
    SET status = 'released', released_at = now(), released_reason = trim(p_reason), released_by = auth.uid()
    WHERE order_id = o.id AND status = 'active';
  SELECT * INTO v FROM vehicles WHERE id = o.vehicle_id;
  IF v.status = 'reserved' THEN
    UPDATE vehicles SET status = 'available' WHERE id = v.id;
  END IF;
  PERFORM set_config('raptors.order_fn', 'off', true);
  RETURN o;
END;
$$;

CREATE OR REPLACE FUNCTION set_order_status(p_id uuid, p_status order_status)
RETURNS orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  o orders;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO moves an order on';
  END IF;
  IF p_status NOT IN ('preparing_documents', 'export_in_progress', 'shipped', 'arrived', 'closed') THEN
    RAISE EXCEPTION 'this status is set by payments, not by hand';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR o.status = 'cancelled' THEN
    RAISE EXCEPTION 'order not found';
  END IF;
  IF o.status NOT IN ('paid_in_full', 'preparing_documents', 'export_in_progress', 'shipped', 'arrived', 'closed')
     AND NOT order_allows_step(p_id, 'buy_vehicle') THEN
    RAISE EXCEPTION 'the order must be paid in full, or the CEO must record an override';
  END IF;
  PERFORM set_config('raptors.order_fn', 'on', true);
  UPDATE orders SET status = p_status WHERE id = p_id RETURNING * INTO o;
  PERFORM set_config('raptors.order_fn', 'off', true);
  RETURN o;
END;
$$;

INSERT INTO email_templates (key, audience, name, subject, eyebrow, heading, body, button_label) VALUES
(
  'invoice_sent', 'customer', 'Invoice',
  'Your invoice {{invoice_number}}', 'Invoice', 'Invoice {{invoice_number}}',
  'Your invoice {{invoice_number}} for the {{vehicle_title}} is attached.' || chr(10) || chr(10) ||
  'Total payable to Raptors: {{invoice_total}}. Payment reference: {{payment_ref}}.' || chr(10) || chr(10) ||
  '{{deposit_line}}' || chr(10) || chr(10) ||
  'Pay by international bank transfer using the bank details on the invoice. Use the payment reference so we can match the funds. Do not send a screenshot as proof of payment.',
  NULL
),
(
  'payment_received', 'customer', 'Payment received',
  'Receipt {{receipt_number}}', 'Payment received', 'We have recorded your payment',
  'Thank you. We have seen {{amount}} arrive for order {{order_reference}} (payment reference {{payment_ref}}).' || chr(10) || chr(10) ||
  'Receipt {{receipt_number}} is attached. Paid to date: {{paid_to_date}}. Balance outstanding: {{balance}}.',
  NULL
),
(
  'paid_in_full', 'customer', 'Paid in full',
  'Paid in full · receipt {{receipt_number}}', 'Paid in full', 'This order is paid in full',
  'Thank you. Order {{order_reference}} is paid in full. Receipt {{receipt_number}} is attached.' || chr(10) || chr(10) ||
  'Paid to date: {{paid_to_date}}. We will prepare the export documents next. There is nothing more to pay to Raptors on this invoice.',
  NULL
);

CREATE TRIGGER orders_audit AFTER INSERT OR UPDATE OR DELETE ON orders
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER invoices_audit AFTER INSERT OR UPDATE OR DELETE ON invoices
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER invoice_lines_audit AFTER INSERT OR UPDATE OR DELETE ON invoice_lines
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER payments_audit AFTER INSERT OR UPDATE OR DELETE ON payments
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER receipts_audit AFTER INSERT OR UPDATE OR DELETE ON receipts
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER reservations_audit AFTER INSERT OR UPDATE OR DELETE ON reservations
  FOR EACH ROW EXECUTE FUNCTION audit_row();
CREATE TRIGGER order_overrides_audit AFTER INSERT OR UPDATE OR DELETE ON order_overrides
  FOR EACH ROW EXECUTE FUNCTION audit_row();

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
          'invoice_local_charges', 'payments', 'receipts', 'reservations', 'order_overrides'
        )
      )
    )
  );

DROP POLICY approvals_select ON approval_requests;
CREATE POLICY approvals_select ON approval_requests
  FOR SELECT USING (
    is_aal2() AND (
      auth_role() = 'ceo'
      OR (auth_role() = 'administrator' AND type NOT IN ('quote_discount', 'refund', 'write_off', 'status_override'))
      OR (auth_role() = 'sales' AND type = 'quote_discount')
      OR (auth_role() = 'finance' AND type IN ('refund', 'write_off', 'status_override'))
    )
  );

REVOKE ALL ON orders, invoices, invoice_lines, invoice_local_charges, payments, receipts, reservations, order_overrides
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON orders, invoices, invoice_lines, invoice_local_charges, receipts, reservations, order_overrides TO authenticated;
GRANT SELECT ON payments TO authenticated;
GRANT SELECT ON orders, invoices, invoice_lines, invoice_local_charges, payments, receipts, reservations, order_overrides TO service_role;

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_local_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY orders_select ON orders FOR SELECT USING (can_order_read());
CREATE POLICY invoices_select ON invoices FOR SELECT USING (can_order_read());
CREATE POLICY invoice_lines_select ON invoice_lines FOR SELECT USING (can_order_read());
CREATE POLICY invoice_local_select ON invoice_local_charges FOR SELECT USING (can_order_read());
CREATE POLICY payments_select ON payments FOR SELECT USING (can_money());
CREATE POLICY receipts_select ON receipts FOR SELECT USING (can_order_read());
CREATE POLICY reservations_select ON reservations FOR SELECT USING (can_order_read());
CREATE POLICY overrides_select ON order_overrides FOR SELECT USING (can_order_read());

REVOKE ALL ON FUNCTION can_money(), can_order_read(), wire_settings_ready(),
  order_allows_step(uuid, order_override_step),
  save_invoice(uuid, bigint, date, text), preview_invoice(uuid), send_invoice(uuid),
  attach_invoice_pdf(uuid, text), new_invoice_version(uuid),
  record_payment(uuid, bigint, date, payment_kind, text, boolean),
  attach_receipt_pdf(uuid, text), record_order_override(uuid, order_override_step, text),
  request_money_approval(approval_type, uuid, text, jsonb), approve_money_approval(uuid),
  cancel_order(uuid, text), set_order_status(uuid, order_status),
  apply_payment_effects(uuid)
  FROM PUBLIC;

GRANT EXECUTE ON FUNCTION can_money(), can_order_read(), wire_settings_ready(),
  order_allows_step(uuid, order_override_step),
  save_invoice(uuid, bigint, date, text), preview_invoice(uuid), send_invoice(uuid),
  attach_invoice_pdf(uuid, text), new_invoice_version(uuid),
  record_payment(uuid, bigint, date, payment_kind, text, boolean),
  attach_receipt_pdf(uuid, text), record_order_override(uuid, order_override_step, text),
  request_money_approval(approval_type, uuid, text, jsonb), approve_money_approval(uuid),
  cancel_order(uuid, text), set_order_status(uuid, order_status)
  TO authenticated;

REVOKE ALL ON FUNCTION apply_payment_effects(uuid) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
