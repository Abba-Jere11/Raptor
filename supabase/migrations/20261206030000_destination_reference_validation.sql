-- Keep existing destination IDs and text; validate only new or changed pairs.
DO $$
BEGIN
  IF to_regclass('public.form_reference_values') IS NULL OR
     obj_description(to_regclass('public.form_reference_values'), 'pg_class') IS DISTINCT FROM 'Raptors form reference catalogue v1' THEN
    RAISE EXCEPTION 'Apply the form reference foundation migration first';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION validate_destination_reference_values()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_country uuid;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.country IS DISTINCT FROM OLD.country OR NEW.port IS DISTINCT FROM OLD.port THEN
    SELECT id INTO selected_country FROM form_reference_values
      WHERE category = 'country' AND active AND name = NEW.country;
    IF selected_country IS NULL OR NOT EXISTS (
      SELECT 1 FROM form_reference_values
      WHERE category = 'port' AND active AND parent_id = selected_country AND name = NEW.port
    ) THEN
      RAISE EXCEPTION 'Choose an active country and a port belonging to that country.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS destinations_reference_guard ON destinations;
CREATE TRIGGER destinations_reference_guard BEFORE INSERT OR UPDATE OF country, port ON destinations
  FOR EACH ROW EXECUTE FUNCTION validate_destination_reference_values();

REVOKE ALL ON FUNCTION validate_destination_reference_values() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
