-- Catalogue IDs are optional; manually entered names remain verbatim text.
ALTER TABLE public.enquiry_sourcing_details
  ADD COLUMN IF NOT EXISTS make_reference_id uuid REFERENCES public.form_reference_values(id),
  ADD COLUMN IF NOT EXISTS model_reference_id uuid REFERENCES public.form_reference_values(id);

CREATE OR REPLACE FUNCTION public.validate_sourcing_reference_values()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.make_reference_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE id = NEW.make_reference_id AND category = 'make' AND active AND name = NEW.make
  ) THEN RAISE EXCEPTION 'The selected make is no longer available.'; END IF;
  IF NEW.model_reference_id IS NOT NULL AND (NEW.make_reference_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE id = NEW.model_reference_id AND category = 'model' AND active
      AND parent_id = NEW.make_reference_id AND name = NEW.model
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
REVOKE ALL ON FUNCTION public.validate_sourcing_reference_values() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_sourcing_enquiry(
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
    WHERE item.key NOT IN ('make','model','make_reference_id','model_reference_id','variant','year_preference',
      'budget','condition','body_style','mileage','color','destination','timeframe','budget_max','budget_currency',
      'destination_country','destination_port','destination_country_id','destination_port_id')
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
    enquiry_id, make, model, make_reference_id, model_reference_id, variant, year_preference,
    budget, condition, body_style, mileage, color, destination, timeframe, budget_max,
    budget_currency, destination_country, destination_port, destination_country_id, destination_port_id
  ) VALUES (
    saved.enquiry_id, p_details->>'make', p_details->>'model',
    nullif(p_details->>'make_reference_id', '')::uuid, nullif(p_details->>'model_reference_id', '')::uuid,
    p_details->>'variant', p_details->>'year_preference', p_details->>'budget', p_details->>'condition',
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
REVOKE ALL ON FUNCTION public.submit_sourcing_enquiry(text,text,text,text,uuid,uuid,text,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_sourcing_enquiry(text,text,text,text,uuid,uuid,text,text,text,text,jsonb) TO service_role;
NOTIFY pgrst, 'reload schema';
