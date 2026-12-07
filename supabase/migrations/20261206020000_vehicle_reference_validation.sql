-- Preserve the existing text snapshots; require approved references only for
-- new or changed vehicle values and new structured sourcing submissions.
DO $$
BEGIN
  IF to_regclass('public.form_reference_values') IS NULL OR to_regclass('public.enquiry_sourcing_details') IS NULL THEN
    RAISE EXCEPTION 'Apply the structured sourcing and form reference migrations first';
  END IF;
END;
$$;

ALTER TABLE enquiry_sourcing_details
  DROP CONSTRAINT IF EXISTS enquiry_sourcing_details_make_check,
  DROP CONSTRAINT IF EXISTS enquiry_sourcing_details_model_check,
  DROP CONSTRAINT IF EXISTS enquiry_sourcing_details_body_style_check,
  DROP CONSTRAINT IF EXISTS enquiry_sourcing_details_condition_check;
ALTER TABLE enquiry_sourcing_details
  ADD CONSTRAINT enquiry_sourcing_details_make_check CHECK (make IS NULL OR char_length(make) <= 120),
  ADD CONSTRAINT enquiry_sourcing_details_model_check CHECK (model IS NULL OR char_length(model) <= 120),
  ADD CONSTRAINT enquiry_sourcing_details_body_style_check CHECK (body_style IS NULL OR char_length(body_style) <= 120),
  ADD CONSTRAINT enquiry_sourcing_details_condition_check CHECK (condition IS NULL OR char_length(condition) <= 120);

CREATE OR REPLACE FUNCTION validate_vehicle_reference_values()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_make uuid;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.make IS DISTINCT FROM OLD.make OR NEW.model IS DISTINCT FROM OLD.model THEN
    SELECT id INTO selected_make FROM form_reference_values
      WHERE category = 'make' AND active AND name = NEW.make;
    IF selected_make IS NULL OR NOT EXISTS (
      SELECT 1 FROM form_reference_values
      WHERE category = 'model' AND active AND parent_id = selected_make AND name = NEW.model
    ) THEN
      RAISE EXCEPTION 'Choose an active make and a model belonging to that make.';
    END IF;
  END IF;
  IF (TG_OP = 'INSERT' OR NEW.body IS DISTINCT FROM OLD.body) AND NEW.body IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'body' AND active AND name = NEW.body
  ) THEN RAISE EXCEPTION 'Choose an active body style.'; END IF;
  IF (TG_OP = 'INSERT' OR NEW.fuel IS DISTINCT FROM OLD.fuel) AND NEW.fuel IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'fuel' AND active AND name = NEW.fuel
  ) THEN RAISE EXCEPTION 'Choose an active fuel type.'; END IF;
  IF (TG_OP = 'INSERT' OR NEW.transmission IS DISTINCT FROM OLD.transmission) AND NEW.transmission IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'transmission' AND active AND name = NEW.transmission
  ) THEN RAISE EXCEPTION 'Choose an active transmission.'; END IF;
  IF (TG_OP = 'INSERT' OR NEW.drivetrain IS DISTINCT FROM OLD.drivetrain) AND NEW.drivetrain IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'drivetrain' AND active AND name = NEW.drivetrain
  ) THEN RAISE EXCEPTION 'Choose an active drivetrain.'; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vehicles_reference_guard ON vehicles;
CREATE TRIGGER vehicles_reference_guard BEFORE INSERT OR UPDATE OF make, model, body, fuel, transmission, drivetrain ON vehicles
  FOR EACH ROW EXECUTE FUNCTION validate_vehicle_reference_values();

CREATE OR REPLACE FUNCTION validate_sourcing_reference_values()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_make uuid;
BEGIN
  IF NEW.make IS NOT NULL THEN
    SELECT id INTO selected_make FROM form_reference_values
      WHERE category = 'make' AND active AND name = NEW.make;
    IF selected_make IS NULL THEN
      RAISE EXCEPTION 'The selected make is no longer available.';
    END IF;
  END IF;
  IF NEW.model IS NOT NULL AND (selected_make IS NULL OR NOT EXISTS (
    SELECT 1 FROM form_reference_values
    WHERE category = 'model' AND active AND parent_id = selected_make AND name = NEW.model
  )) THEN
    RAISE EXCEPTION 'The selected model is no longer available for that make.';
  END IF;
  IF NEW.body_style IS NOT NULL AND NEW.body_style <> 'No preference' AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'body' AND active AND name = NEW.body_style
  ) THEN
    RAISE EXCEPTION 'The selected body style is no longer available.';
  END IF;
  IF NEW.condition IS NOT NULL AND NEW.condition <> 'No preference' AND NOT EXISTS (
    SELECT 1 FROM form_reference_values WHERE category = 'condition' AND active AND name = NEW.condition
  ) THEN
    RAISE EXCEPTION 'The selected condition is no longer available.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enquiry_sourcing_reference_guard ON enquiry_sourcing_details;
CREATE TRIGGER enquiry_sourcing_reference_guard BEFORE INSERT ON enquiry_sourcing_details
  FOR EACH ROW EXECUTE FUNCTION validate_sourcing_reference_values();

REVOKE ALL ON FUNCTION validate_vehicle_reference_values(), validate_sourcing_reference_values() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
