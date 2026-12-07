-- Public submission workflows: vehicle requests and contact messages.
-- All public writes use SECURITY DEFINER functions and the service role only.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'public_submission_status') THEN
    CREATE TYPE public_submission_status AS ENUM ('new', 'contacted', 'closed', 'spam');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS vehicle_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(email) <= 254),
  phone text CHECK (phone IS NULL OR char_length(phone) <= 40),
  preferred_contact contact_preference NOT NULL DEFAULT 'email',
  make text NOT NULL CHECK (char_length(trim(make)) BETWEEN 1 AND 80),
  model text NOT NULL CHECK (char_length(trim(model)) BETWEEN 1 AND 120),
  condition text CHECK (condition IS NULL OR char_length(condition) <= 40),
  year_range text CHECK (year_range IS NULL OR char_length(year_range) <= 40),
  steering text CHECK (steering IS NULL OR char_length(steering) <= 40),
  options text CHECK (options IS NULL OR char_length(options) <= 500),
  country text CHECK (country IS NULL OR char_length(country) <= 80),
  port text CHECK (port IS NULL OR char_length(port) <= 80),
  budget_cents integer CHECK (budget_cents IS NULL OR budget_cents >= 0),
  timing text CHECK (timing IS NULL OR char_length(timing) <= 80),
  message text CHECK (message IS NULL OR char_length(message) <= 2000),
  source_path text CHECK (source_path IS NULL OR char_length(source_path) <= 300),
  status public_submission_status NOT NULL DEFAULT 'new',
  assigned_to uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vehicle_requests_inbox_idx ON vehicle_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS vehicle_requests_email_idx ON vehicle_requests (lower(email), created_at DESC);

CREATE TABLE IF NOT EXISTS contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(email) <= 254),
  phone text CHECK (phone IS NULL OR char_length(phone) <= 40),
  preferred_contact contact_preference NOT NULL DEFAULT 'email',
  subject text NOT NULL CHECK (char_length(trim(subject)) BETWEEN 2 AND 200),
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 2000),
  source_path text CHECK (source_path IS NULL OR char_length(source_path) <= 300),
  status public_submission_status NOT NULL DEFAULT 'new',
  assigned_to uuid REFERENCES staff_users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contact_messages_inbox_idx ON contact_messages (status, created_at DESC);
CREATE INDEX IF NOT EXISTS contact_messages_email_idx ON contact_messages (lower(email), created_at DESC);

ALTER TABLE vehicle_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vehicle_requests_staff_select ON vehicle_requests;
CREATE POLICY vehicle_requests_staff_select ON vehicle_requests
  FOR SELECT USING (is_aal2() AND auth_role() IN ('ceo', 'sales'));
DROP POLICY IF EXISTS vehicle_requests_staff_update ON vehicle_requests;
CREATE POLICY vehicle_requests_staff_update ON vehicle_requests
  FOR UPDATE USING (is_aal2() AND auth_role() IN ('ceo', 'sales'))
  WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'sales'));

DROP POLICY IF EXISTS contact_messages_staff_select ON contact_messages;
CREATE POLICY contact_messages_staff_select ON contact_messages
  FOR SELECT USING (is_aal2() AND auth_role() IN ('ceo', 'sales'));
DROP POLICY IF EXISTS contact_messages_staff_update ON contact_messages;
CREATE POLICY contact_messages_staff_update ON contact_messages
  FOR UPDATE USING (is_aal2() AND auth_role() IN ('ceo', 'sales'))
  WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'sales'));

REVOKE ALL ON TABLE vehicle_requests, contact_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON TABLE vehicle_requests, contact_messages TO authenticated;

CREATE OR REPLACE FUNCTION submit_vehicle_request(
  p_name text,
  p_email text,
  p_phone text,
  p_preferred text,
  p_make text,
  p_model text,
  p_condition text,
  p_year_range text,
  p_steering text,
  p_options text,
  p_country text,
  p_port text,
  p_budget_cents integer,
  p_timing text,
  p_message text,
  p_rate_key text,
  p_source_path text
)
RETURNS TABLE (request_id uuid, reference text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r vehicle_requests;
  email_clean text := lower(trim(coalesce(p_email, '')));
  ceo_id uuid;
BEGIN
  IF p_rate_key IS NULL OR length(p_rate_key) < 8 THEN RAISE EXCEPTION 'missing rate key'; END IF;
  IF (SELECT count(*) FROM enquiry_rate WHERE key = p_rate_key AND at > now() - interval '1 hour') >= 5
     OR (SELECT count(*) FROM enquiry_rate WHERE key = 'email:' || email_clean AND at > now() - interval '1 hour') >= 5
  THEN RAISE EXCEPTION 'too many requests' USING ERRCODE = 'P0429'; END IF;
  INSERT INTO enquiry_rate (key) VALUES (p_rate_key), ('email:' || email_clean);

  IF char_length(trim(coalesce(p_name, ''))) < 2 THEN RAISE EXCEPTION 'name is required'; END IF;
  IF email_clean !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'valid email is required'; END IF;
  IF char_length(trim(coalesce(p_make, ''))) = 0 OR char_length(trim(coalesce(p_model, ''))) = 0 THEN RAISE EXCEPTION 'make and model are required'; END IF;
  IF p_preferred NOT IN ('email', 'whatsapp', 'phone') THEN RAISE EXCEPTION 'invalid contact preference'; END IF;
  IF p_preferred != 'email' AND char_length(trim(coalesce(p_phone, ''))) < 7 THEN RAISE EXCEPTION 'phone is required'; END IF;

  SELECT id INTO ceo_id FROM staff_users WHERE role = 'ceo' AND status = 'active' ORDER BY created_at LIMIT 1;
  INSERT INTO vehicle_requests (
    reference, name, email, phone, preferred_contact, make, model, condition, year_range,
    steering, options, country, port, budget_cents, timing, message, source_path, assigned_to
  ) VALUES (
    next_document_number('VR'), trim(p_name), email_clean, nullif(trim(coalesce(p_phone, '')), ''), p_preferred,
    trim(p_make), trim(p_model), nullif(trim(coalesce(p_condition, '')), ''), nullif(trim(coalesce(p_year_range, '')), ''),
    nullif(trim(coalesce(p_steering, '')), ''), nullif(trim(coalesce(p_options, '')), ''), nullif(trim(coalesce(p_country, '')), ''),
    nullif(trim(coalesce(p_port, '')), ''), p_budget_cents, nullif(trim(coalesce(p_timing, '')), ''),
    nullif(trim(coalesce(p_message, '')), ''), p_source_path, ceo_id
  ) RETURNING * INTO r;

  request_id := r.id;
  reference := r.reference;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION submit_contact_message(
  p_name text,
  p_email text,
  p_phone text,
  p_preferred text,
  p_subject text,
  p_message text,
  p_rate_key text,
  p_source_path text
)
RETURNS TABLE (message_id uuid, reference text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  m contact_messages;
  email_clean text := lower(trim(coalesce(p_email, '')));
  ceo_id uuid;
BEGIN
  IF p_rate_key IS NULL OR length(p_rate_key) < 8 THEN RAISE EXCEPTION 'missing rate key'; END IF;
  IF (SELECT count(*) FROM enquiry_rate WHERE key = p_rate_key AND at > now() - interval '1 hour') >= 5
     OR (SELECT count(*) FROM enquiry_rate WHERE key = 'email:' || email_clean AND at > now() - interval '1 hour') >= 5
  THEN RAISE EXCEPTION 'too many requests' USING ERRCODE = 'P0429'; END IF;
  INSERT INTO enquiry_rate (key) VALUES (p_rate_key), ('email:' || email_clean);

  IF char_length(trim(coalesce(p_name, ''))) < 2 THEN RAISE EXCEPTION 'name is required'; END IF;
  IF email_clean !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'valid email is required'; END IF;
  IF char_length(trim(coalesce(p_subject, ''))) < 2 THEN RAISE EXCEPTION 'subject is required'; END IF;
  IF char_length(trim(coalesce(p_message, ''))) < 1 THEN RAISE EXCEPTION 'message is required'; END IF;
  IF p_preferred NOT IN ('email', 'whatsapp', 'phone') THEN RAISE EXCEPTION 'invalid contact preference'; END IF;
  IF p_preferred != 'email' AND char_length(trim(coalesce(p_phone, ''))) < 7 THEN RAISE EXCEPTION 'phone is required'; END IF;

  SELECT id INTO ceo_id FROM staff_users WHERE role = 'ceo' AND status = 'active' ORDER BY created_at LIMIT 1;
  INSERT INTO contact_messages (
    reference, name, email, phone, preferred_contact, subject, message, source_path, assigned_to
  ) VALUES (
    next_document_number('C'), trim(p_name), email_clean, nullif(trim(coalesce(p_phone, '')), ''), p_preferred,
    trim(p_subject), trim(p_message), p_source_path, ceo_id
  ) RETURNING * INTO m;

  message_id := m.id;
  reference := m.reference;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION submit_vehicle_request(text, text, text, text, text, text, text, text, text, text, text, text, integer, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_vehicle_request(text, text, text, text, text, text, text, text, text, text, text, text, integer, text, text, text, text) TO service_role;

REVOKE ALL ON FUNCTION submit_contact_message(text, text, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_contact_message(text, text, text, text, text, text, text, text) TO service_role;
