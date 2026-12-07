-- Add sourcing details and immutable vehicle context without rewriting existing records.
DO $$
BEGIN
  IF to_regclass('public.enquiry_sourcing_details') IS NULL OR
     to_regclass('public.form_reference_values') IS NULL OR
     to_regprocedure('public.validate_vehicle_reference_values()') IS NULL OR
     to_regprocedure('public.submit_enquiry(text,text,text,text,text,uuid,uuid,text,text,text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'Apply the structured sourcing and vehicle reference validation migrations first';
  END IF;
END;
$$;

ALTER TABLE enquiry_sourcing_details
  ADD COLUMN IF NOT EXISTS budget_max text,
  ADD COLUMN IF NOT EXISTS budget_currency text,
  ADD COLUMN IF NOT EXISTS destination_country text,
  ADD COLUMN IF NOT EXISTS destination_port text,
  ADD COLUMN IF NOT EXISTS destination_country_id uuid REFERENCES form_reference_values(id),
  ADD COLUMN IF NOT EXISTS destination_port_id uuid REFERENCES form_reference_values(id);
ALTER TABLE enquiries
  ADD COLUMN IF NOT EXISTS vehicle_snapshot text,
  ADD COLUMN IF NOT EXISTS vehicle_stock_snapshot text;

CREATE OR REPLACE FUNCTION capture_enquiry_vehicle_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.vehicle_id IS NOT NULL THEN
      SELECT concat_ws(' ', year, make, model, trim), stock_number
      INTO NEW.vehicle_snapshot, NEW.vehicle_stock_snapshot
      FROM vehicles WHERE id = NEW.vehicle_id;
    ELSE
      NEW.vehicle_snapshot := NULL;
      NEW.vehicle_stock_snapshot := NULL;
    END IF;
  ELSIF NEW.vehicle_snapshot IS DISTINCT FROM OLD.vehicle_snapshot OR
        NEW.vehicle_stock_snapshot IS DISTINCT FROM OLD.vehicle_stock_snapshot THEN
    RAISE EXCEPTION 'The original vehicle context cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enquiries_vehicle_snapshot_guard ON enquiries;
CREATE TRIGGER enquiries_vehicle_snapshot_guard BEFORE INSERT OR UPDATE ON enquiries
  FOR EACH ROW EXECUTE FUNCTION capture_enquiry_vehicle_snapshot();
REVOKE ALL ON FUNCTION capture_enquiry_vehicle_snapshot() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION validate_sourcing_reference_values()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  selected_make uuid;
BEGIN
  IF NEW.make IS NOT NULL THEN
    SELECT id INTO selected_make FROM form_reference_values WHERE category = 'make' AND active AND name = NEW.make;
    IF selected_make IS NULL THEN RAISE EXCEPTION 'The selected make is no longer available.'; END IF;
  END IF;
  IF NEW.model IS NOT NULL AND (selected_make IS NULL OR NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'model' AND active AND parent_id = selected_make AND name = NEW.model
  )) THEN RAISE EXCEPTION 'The selected model is no longer available for that make.'; END IF;
  IF NEW.body_style IS NOT NULL AND NEW.body_style <> 'No preference' AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'body' AND active AND name = NEW.body_style
  ) THEN RAISE EXCEPTION 'The selected body style is no longer available.'; END IF;
  IF NEW.condition IS NOT NULL AND NEW.condition <> 'No preference' AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'condition' AND active AND name = NEW.condition
  ) THEN RAISE EXCEPTION 'The selected condition is no longer available.'; END IF;
  IF NEW.budget_max IS NOT NULL AND (char_length(NEW.budget_max) > 30 OR NEW.budget_max !~ '^[0-9]+(\.[0-9]+)?$') THEN
    RAISE EXCEPTION 'Enter a valid maximum budget.';
  END IF;
  IF (NEW.budget_max IS NULL) <> (NEW.budget_currency IS NULL) OR
     (NEW.budget_currency IS NOT NULL AND NEW.budget_currency !~ '^[A-Z]{3}$') THEN
    RAISE EXCEPTION 'Enter a maximum budget and a three-letter currency code.';
  END IF;
  IF (NEW.destination_country IS NOT NULL AND char_length(NEW.destination_country) > 120) OR
     (NEW.destination_port IS NOT NULL AND char_length(NEW.destination_port) > 120) OR
     (NEW.destination_port IS NOT NULL AND NEW.destination_country IS NULL) THEN
    RAISE EXCEPTION 'Enter a destination country before a port.';
  END IF;
  IF NEW.destination_country_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE id = NEW.destination_country_id AND category = 'country' AND active AND name = NEW.destination_country
  ) THEN RAISE EXCEPTION 'The selected destination country is no longer available.'; END IF;
  IF NEW.destination_port_id IS NOT NULL AND (NEW.destination_country_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE id = NEW.destination_port_id AND category = 'port' AND active
      AND parent_id = NEW.destination_country_id AND name = NEW.destination_port
  )) THEN RAISE EXCEPTION 'The selected destination port is no longer available for that country.'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enquiry_sourcing_reference_guard ON enquiry_sourcing_details;
CREATE TRIGGER enquiry_sourcing_reference_guard BEFORE INSERT ON enquiry_sourcing_details
  FOR EACH ROW EXECUTE FUNCTION validate_sourcing_reference_values();
REVOKE ALL ON FUNCTION validate_sourcing_reference_values() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION submit_enquiry(
  p_kind text, p_name text, p_email text, p_whatsapp text, p_preferred text,
  p_vehicle_id uuid, p_destination_id uuid, p_destination_other text, p_message text,
  p_rate_key text, p_source_path text, p_subject text DEFAULT NULL
)
RETURNS TABLE (enquiry_id uuid, reference text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
  c customers;
  e enquiries;
  ceo_id uuid;
  email_clean text := lower(trim(coalesce(p_email, '')));
  kind_value enquiry_kind;
  preferred_value contact_preference;
BEGIN
  IF p_rate_key IS NULL OR length(p_rate_key) < 8 THEN RAISE EXCEPTION 'missing rate key'; END IF;
  IF p_kind NOT IN ('quote_request', 'enquiry', 'information') THEN RAISE EXCEPTION 'invalid enquiry kind'; END IF;
  kind_value := p_kind::enquiry_kind;
  IF coalesce(p_preferred, 'email') NOT IN ('email', 'whatsapp', 'phone') THEN RAISE EXCEPTION 'invalid contact preference'; END IF;
  preferred_value := coalesce(p_preferred, 'email')::contact_preference;
  IF (SELECT count(*) FROM enquiry_rate WHERE key = p_rate_key AND at > now() - interval '1 hour') >= 5
     OR (SELECT count(*) FROM enquiry_rate WHERE key = 'email:' || email_clean AND at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'too many requests' USING ERRCODE = 'P0429';
  END IF;
  INSERT INTO enquiry_rate (key) VALUES (p_rate_key), ('email:' || email_clean);
  IF p_vehicle_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM vehicles WHERE id = p_vehicle_id AND is_mock = false AND status IN ('available', 'reserved', 'sold')
  ) THEN RAISE EXCEPTION 'that vehicle is not on the public list'; END IF;
  IF kind_value IN ('quote_request', 'information') AND p_vehicle_id IS NULL THEN
    RAISE EXCEPTION 'this enquiry needs a vehicle';
  END IF;
  IF kind_value = 'quote_request' AND p_destination_id IS NULL AND nullif(trim(coalesce(p_destination_other, '')), '') IS NULL THEN
    RAISE EXCEPTION 'a quote request needs a destination';
  END IF;
  IF p_destination_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM destinations WHERE id = p_destination_id) THEN
    RAISE EXCEPTION 'unknown destination';
  END IF;
  INSERT INTO customers (name, email, whatsapp, preferred_contact)
  VALUES (trim(p_name), email_clean, nullif(trim(coalesce(p_whatsapp, '')), ''), preferred_value)
  ON CONFLICT ((lower(email))) DO UPDATE
    SET name = EXCLUDED.name, whatsapp = coalesce(EXCLUDED.whatsapp, customers.whatsapp),
        preferred_contact = EXCLUDED.preferred_contact
  RETURNING * INTO c;
  SELECT id INTO ceo_id FROM staff_users WHERE role = 'ceo' AND status = 'active' ORDER BY created_at LIMIT 1;
  INSERT INTO enquiries (
    reference, kind, customer_id, vehicle_id, destination_id, destination_other, message,
    preferred_contact, assigned_to, source_path, subject
  ) VALUES (
    next_document_number('ENQ'), kind_value, c.id, p_vehicle_id, p_destination_id,
    nullif(trim(coalesce(p_destination_other, '')), ''),
    CASE WHEN nullif(trim(coalesce(p_message, '')), '') IS NULL THEN NULL ELSE p_message END,
    preferred_value, ceo_id, p_source_path, nullif(trim(coalesce(p_subject, '')), '')
  ) RETURNING * INTO e;
  INSERT INTO enquiry_events (enquiry_id, kind, to_status) VALUES (e.id, 'received', 'new');
  enquiry_id := e.id;
  reference := e.reference;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION submit_enquiry(text,text,text,text,text,uuid,uuid,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_enquiry(text,text,text,text,text,uuid,uuid,text,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION submit_sourcing_enquiry(
  p_name text, p_email text, p_whatsapp text, p_preferred text, p_vehicle_id uuid,
  p_destination_id uuid, p_destination_other text, p_message text, p_rate_key text,
  p_source_path text, p_details jsonb
)
RETURNS TABLE (enquiry_id uuid, reference text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE saved record;
BEGIN
  IF p_details IS NULL OR jsonb_typeof(p_details) <> 'object' OR EXISTS (
    SELECT 1 FROM jsonb_each(p_details) AS item
    WHERE item.key NOT IN ('make','model','variant','year_preference','budget','condition','body_style',
      'mileage','color','destination','timeframe','budget_max','budget_currency','destination_country',
      'destination_port','destination_country_id','destination_port_id')
      OR jsonb_typeof(item.value) NOT IN ('string','null')
  ) THEN RAISE EXCEPTION 'invalid sourcing details'; END IF;
  IF nullif(trim(coalesce(p_message, '')), '') IS NULL AND NOT EXISTS (
    SELECT 1 FROM jsonb_each_text(p_details) AS item WHERE nullif(trim(item.value), '') IS NOT NULL
  ) THEN RAISE EXCEPTION 'sourcing requirements or message required'; END IF;
  SELECT * INTO STRICT saved FROM submit_enquiry(
    'enquiry', p_name, p_email, p_whatsapp, p_preferred, p_vehicle_id, p_destination_id,
    p_destination_other, p_message, p_rate_key, p_source_path, 'Vehicle sourcing request'
  );
  INSERT INTO enquiry_sourcing_details (
    enquiry_id, make, model, variant, year_preference, budget, condition, body_style, mileage,
    color, destination, timeframe, budget_max, budget_currency, destination_country,
    destination_port, destination_country_id, destination_port_id
  ) VALUES (
    saved.enquiry_id, p_details->>'make', p_details->>'model', p_details->>'variant',
    p_details->>'year_preference', p_details->>'budget', p_details->>'condition',
    p_details->>'body_style', p_details->>'mileage', p_details->>'color', p_details->>'destination',
    p_details->>'timeframe', p_details->>'budget_max', p_details->>'budget_currency',
    p_details->>'destination_country', p_details->>'destination_port',
    nullif(p_details->>'destination_country_id', '')::uuid, nullif(p_details->>'destination_port_id', '')::uuid
  );
  enquiry_id := saved.enquiry_id;
  reference := saved.reference;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION submit_sourcing_enquiry(text,text,text,text,uuid,uuid,text,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_sourcing_enquiry(text,text,text,text,uuid,uuid,text,text,text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION create_sourcing_quote(p_enquiry_id uuid, p_destination_id uuid, p_vehicle_id uuid)
RETURNS quotes LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE e enquiries; result quotes;
BEGIN
  IF can_quote() IS NOT TRUE THEN RAISE EXCEPTION 'only the CEO or authorised Sales staff prepare quotations'; END IF;
  SELECT * INTO e FROM enquiries WHERE id = p_enquiry_id FOR UPDATE;
  IF NOT FOUND OR e.kind <> 'enquiry' OR e.subject IS DISTINCT FROM 'Vehicle sourcing request'
     OR e.vehicle_id IS NOT NULL OR e.status IN ('won', 'lost', 'spam')
     OR NOT EXISTS (SELECT 1 FROM enquiry_sourcing_details WHERE enquiry_id = e.id) THEN
    RAISE EXCEPTION 'this sourcing enquiry cannot be linked to a vehicle';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM vehicles WHERE id = p_vehicle_id AND status = 'available' AND NOT is_mock) THEN
    RAISE EXCEPTION 'choose an available vehicle';
  END IF;
  UPDATE enquiries SET vehicle_id = p_vehicle_id WHERE id = e.id;
  SELECT * INTO result FROM create_quote(e.id, p_destination_id);
  INSERT INTO enquiry_events (enquiry_id, kind, note, actor_id)
  VALUES (e.id, 'quote', 'Vehicle selected for a sourcing quotation.', auth.uid());
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION create_sourcing_quote(uuid,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_sourcing_quote(uuid,uuid,uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
