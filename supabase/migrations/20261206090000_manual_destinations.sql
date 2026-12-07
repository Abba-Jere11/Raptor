-- Manual destination labels stay on the destination record; they do not
-- automatically become approved catalogue entries.
ALTER TABLE public.destinations
  ADD COLUMN IF NOT EXISTS country_manual boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS port_manual boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.validate_destination_reference_values()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  selected_country uuid;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.country IS DISTINCT FROM OLD.country OR NEW.port IS DISTINCT FROM OLD.port
     OR NEW.country_manual IS DISTINCT FROM OLD.country_manual OR NEW.port_manual IS DISTINCT FROM OLD.port_manual THEN
    IF NEW.country_manual THEN
      IF NOT NEW.port_manual THEN RAISE EXCEPTION 'Enter the port manually for this country.'; END IF;
    ELSE
      SELECT id INTO selected_country FROM form_reference_values
        WHERE category = 'country' AND active AND name = NEW.country;
      IF selected_country IS NULL THEN RAISE EXCEPTION 'Choose an active country.'; END IF;
      IF NOT NEW.port_manual AND NOT EXISTS (
        SELECT 1 FROM form_reference_values
        WHERE category = 'port' AND active AND parent_id = selected_country AND name = NEW.port
      ) THEN RAISE EXCEPTION 'Choose an active port belonging to that country.'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS destinations_reference_guard ON public.destinations;
CREATE TRIGGER destinations_reference_guard
  BEFORE INSERT OR UPDATE OF country, port, country_manual, port_manual ON public.destinations
  FOR EACH ROW EXECUTE FUNCTION public.validate_destination_reference_values();
REVOKE ALL ON FUNCTION public.validate_destination_reference_values() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
