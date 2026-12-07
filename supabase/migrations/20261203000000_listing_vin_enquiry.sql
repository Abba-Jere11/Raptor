-- Listing: create as available, unlist/relist (withdrawn ↔ available).
-- VIN optional. Enquiry subject for contact form.

-- ---------------------------------------------------------------------------
-- VIN optional
-- ---------------------------------------------------------------------------
ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS vehicles_vin_key;
ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS vehicles_vin_check;
ALTER TABLE vehicles ALTER COLUMN vin DROP NOT NULL;
ALTER TABLE vehicles ALTER COLUMN status SET DEFAULT 'available';
ALTER TABLE vehicles ADD CONSTRAINT vehicles_vin_format
  CHECK (vin IS NULL OR vin ~ '^[A-HJ-NPR-Z0-9]{17}$');
DROP INDEX IF EXISTS vehicles_vin_unique;
CREATE UNIQUE INDEX vehicles_vin_unique ON vehicles (vin) WHERE vin IS NOT NULL;

-- ---------------------------------------------------------------------------
-- vehicles_guard: available on insert; relist from withdrawn; CEO may edit
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION vehicles_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  allow text;
  role staff_role;
BEGIN
  allow := current_setting('raptors.allow_consequential_edit', true);
  role := auth_role();

  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'available' AND NEW.status IS DISTINCT FROM 'draft' THEN
      RAISE EXCEPTION 'new vehicles must start as available or draft';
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
    IF OLD.status IN ('approved', 'available') AND coalesce(role::text, '') IS DISTINCT FROM 'ceo' THEN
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

  IF NEW.status = 'available' AND OLD.status NOT IN ('approved', 'withdrawn', 'draft') THEN
    RAISE EXCEPTION 'only an approved, draft or unlisted vehicle can be marked available';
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

  IF NEW.status = 'available' AND OLD.status = 'withdrawn' THEN
    NEW.withdrawn_reason := NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Enquiry subject
-- ---------------------------------------------------------------------------
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS subject text;

DROP FUNCTION IF EXISTS submit_enquiry(
  enquiry_kind, text, text, text, contact_preference, uuid, uuid, text, text, text, text
);

DROP FUNCTION IF EXISTS submit_enquiry(
  text, text, text, text, text, uuid, uuid, text, text, text, text
);

CREATE OR REPLACE FUNCTION submit_enquiry(
  p_kind text,
  p_name text,
  p_email text,
  p_whatsapp text,
  p_preferred text,
  p_vehicle_id uuid,
  p_destination_id uuid,
  p_destination_other text,
  p_message text,
  p_rate_key text,
  p_source_path text,
  p_subject text DEFAULT NULL
)
RETURNS TABLE (enquiry_id uuid, reference text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  c customers;
  e enquiries;
  ceo_id uuid;
  email_clean text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF p_rate_key IS NULL OR length(p_rate_key) < 8 THEN
    RAISE EXCEPTION 'missing rate key';
  END IF;
  IF (SELECT count(*) FROM enquiry_rate WHERE key = p_rate_key AND at > now() - interval '1 hour') >= 5
     OR (SELECT count(*) FROM enquiry_rate WHERE key = 'email:' || email_clean AND at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'too many requests' USING ERRCODE = 'P0429';
  END IF;
  INSERT INTO enquiry_rate (key) VALUES (p_rate_key), ('email:' || email_clean);

  IF p_vehicle_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM vehicles WHERE id = p_vehicle_id AND is_mock = false AND status IN ('available', 'reserved', 'sold')
  ) THEN
    RAISE EXCEPTION 'that vehicle is not on the public list';
  END IF;
  IF p_kind = 'quote_request' AND p_vehicle_id IS NULL THEN
    RAISE EXCEPTION 'a quote request needs a vehicle';
  END IF;
  IF p_destination_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM destinations WHERE id = p_destination_id) THEN
    RAISE EXCEPTION 'unknown destination';
  END IF;

  INSERT INTO customers (name, email, whatsapp, preferred_contact)
  VALUES (trim(p_name), email_clean, nullif(trim(coalesce(p_whatsapp, '')), ''), coalesce(p_preferred, 'email')::contact_preference)
  ON CONFLICT ((lower(email))) DO UPDATE
    SET name = EXCLUDED.name,
        whatsapp = coalesce(EXCLUDED.whatsapp, customers.whatsapp),
        preferred_contact = EXCLUDED.preferred_contact
  RETURNING * INTO c;

  SELECT id INTO ceo_id FROM staff_users WHERE role = 'ceo' AND status = 'active' ORDER BY created_at LIMIT 1;

  INSERT INTO enquiries (
    reference, kind, customer_id, vehicle_id, destination_id, destination_other, message,
    preferred_contact, assigned_to, source_path, subject
  )
  VALUES (
    next_document_number('ENQ'), p_kind::enquiry_kind, c.id, p_vehicle_id, p_destination_id,
    nullif(trim(coalesce(p_destination_other, '')), ''), nullif(trim(coalesce(p_message, '')), ''),
    p_preferred::contact_preference, ceo_id, p_source_path,
    nullif(trim(coalesce(p_subject, '')), '')
  )
  RETURNING * INTO e;

  INSERT INTO enquiry_events (enquiry_id, kind, to_status) VALUES (e.id, 'received', 'new');

  enquiry_id := e.id;
  reference := e.reference;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION submit_enquiry(text, text, text, text, text, uuid, uuid, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION submit_enquiry(text, text, text, text, text, uuid, uuid, text, text, text, text, text) TO service_role;
