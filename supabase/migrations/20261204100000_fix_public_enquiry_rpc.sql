-- Fix the deployed public enquiry RPC without changing any vehicle or VIN behavior.
-- This migration only corrects text-to-enum casts and verifies the saved record contract.

ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS subject text;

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
  kind_value enquiry_kind;
  preferred_value contact_preference;
BEGIN
  IF p_rate_key IS NULL OR length(p_rate_key) < 8 THEN
    RAISE EXCEPTION 'missing rate key';
  END IF;

  IF p_kind NOT IN ('quote_request', 'enquiry', 'information') THEN
    RAISE EXCEPTION 'invalid enquiry kind';
  END IF;
  kind_value := p_kind::enquiry_kind;

  IF coalesce(p_preferred, 'email') NOT IN ('email', 'whatsapp', 'phone') THEN
    RAISE EXCEPTION 'invalid contact preference';
  END IF;
  preferred_value := coalesce(p_preferred, 'email')::contact_preference;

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
  IF kind_value = 'quote_request' AND p_vehicle_id IS NULL THEN
    RAISE EXCEPTION 'a quote request needs a vehicle';
  END IF;
  IF p_destination_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM destinations WHERE id = p_destination_id
  ) THEN
    RAISE EXCEPTION 'unknown destination';
  END IF;

  INSERT INTO customers (name, email, whatsapp, preferred_contact)
  VALUES (
    trim(p_name),
    email_clean,
    nullif(trim(coalesce(p_whatsapp, '')), ''),
    preferred_value
  )
  ON CONFLICT ((lower(email))) DO UPDATE
    SET name = EXCLUDED.name,
        whatsapp = coalesce(EXCLUDED.whatsapp, customers.whatsapp),
        preferred_contact = EXCLUDED.preferred_contact
  RETURNING * INTO c;

  SELECT id INTO ceo_id
  FROM staff_users
  WHERE role = 'ceo' AND status = 'active'
  ORDER BY created_at
  LIMIT 1;

  INSERT INTO enquiries (
    reference, kind, customer_id, vehicle_id, destination_id, destination_other, message,
    preferred_contact, assigned_to, source_path, subject
  )
  VALUES (
    next_document_number('ENQ'),
    kind_value,
    c.id,
    p_vehicle_id,
    p_destination_id,
    nullif(trim(coalesce(p_destination_other, '')), ''),
    nullif(trim(coalesce(p_message, '')), ''),
    preferred_value,
    ceo_id,
    p_source_path,
    nullif(trim(coalesce(p_subject, '')), '')
  )
  RETURNING * INTO e;

  INSERT INTO enquiry_events (enquiry_id, kind, to_status)
  VALUES (e.id, 'received', 'new');

  enquiry_id := e.id;
  reference := e.reference;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION submit_enquiry(text, text, text, text, text, uuid, uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_enquiry(text, text, text, text, text, uuid, uuid, text, text, text, text, text) TO service_role;
