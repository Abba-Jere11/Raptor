-- Keep sourcing requests in the enquiry workflow while storing each preference
-- separately from the customer's message. Existing enquiry messages are untouched.
DO $$
BEGIN
  IF to_regprocedure('public.submit_enquiry(text,text,text,text,text,uuid,uuid,text,text,text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'The current text-based submit_enquiry migration must be applied first';
  END IF;
  IF to_regclass('public.enquiry_sourcing_details') IS NOT NULL
     AND obj_description(to_regclass('public.enquiry_sourcing_details'), 'pg_class') IS DISTINCT FROM 'Raptors structured sourcing enquiry details v1' THEN
    RAISE EXCEPTION 'enquiry_sourcing_details already exists with an unknown definition; review before continuing';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS enquiry_sourcing_details (
  enquiry_id uuid PRIMARY KEY REFERENCES enquiries (id) ON DELETE CASCADE,
  make text CHECK (make IS NULL OR char_length(make) <= 80),
  model text CHECK (model IS NULL OR char_length(model) <= 80),
  variant text CHECK (variant IS NULL OR char_length(variant) <= 80),
  year_preference text CHECK (year_preference IS NULL OR char_length(year_preference) <= 40),
  budget text CHECK (budget IS NULL OR char_length(budget) <= 60),
  condition text CHECK (condition IS NULL OR char_length(condition) <= 40),
  body_style text CHECK (body_style IS NULL OR char_length(body_style) <= 40),
  mileage text CHECK (mileage IS NULL OR char_length(mileage) <= 60),
  color text CHECK (color IS NULL OR char_length(color) <= 100),
  destination text CHECK (destination IS NULL OR char_length(destination) <= 120),
  timeframe text CHECK (timeframe IS NULL OR char_length(timeframe) <= 60)
);
COMMENT ON TABLE enquiry_sourcing_details IS 'Raptors structured sourcing enquiry details v1';

ALTER TABLE enquiry_sourcing_details ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enquiry_sourcing_details FROM PUBLIC, anon, authenticated;
GRANT SELECT ON enquiry_sourcing_details TO authenticated;
GRANT ALL ON enquiry_sourcing_details TO service_role;

DROP POLICY IF EXISTS enquiry_sourcing_details_select ON enquiry_sourcing_details;
CREATE POLICY enquiry_sourcing_details_select ON enquiry_sourcing_details
  FOR SELECT USING (can_quote());

CREATE OR REPLACE FUNCTION submit_sourcing_enquiry(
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
  p_details jsonb
)
RETURNS TABLE (enquiry_id uuid, reference text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  saved record;
BEGIN
  IF p_details IS NULL OR jsonb_typeof(p_details) <> 'object' OR EXISTS (
    SELECT 1 FROM jsonb_each(p_details) AS item
    WHERE item.key NOT IN ('make', 'model', 'variant', 'year_preference', 'budget', 'condition', 'body_style', 'mileage', 'color', 'destination', 'timeframe')
      OR jsonb_typeof(item.value) NOT IN ('string', 'null')
  ) THEN
    RAISE EXCEPTION 'invalid sourcing details';
  END IF;
  IF nullif(trim(coalesce(p_message, '')), '') IS NULL AND NOT EXISTS (
    SELECT 1 FROM jsonb_each_text(p_details) AS item
    WHERE nullif(trim(item.value), '') IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'sourcing requirements or message required';
  END IF;

  SELECT * INTO STRICT saved FROM submit_enquiry(
    'enquiry', p_name, p_email, p_whatsapp, p_preferred, p_vehicle_id,
    p_destination_id, p_destination_other, p_message, p_rate_key,
    p_source_path, 'Vehicle sourcing request'
  );
  INSERT INTO enquiry_sourcing_details (
    enquiry_id, make, model, variant, year_preference, budget, condition,
    body_style, mileage, color, destination, timeframe
  ) VALUES (
    saved.enquiry_id, p_details->>'make', p_details->>'model', p_details->>'variant',
    p_details->>'year_preference', p_details->>'budget', p_details->>'condition',
    p_details->>'body_style', p_details->>'mileage', p_details->>'color',
    p_details->>'destination', p_details->>'timeframe'
  );
  enquiry_id := saved.enquiry_id;
  reference := saved.reference;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION submit_sourcing_enquiry(text, text, text, text, uuid, uuid, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION submit_sourcing_enquiry(text, text, text, text, uuid, uuid, text, text, text, text, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
