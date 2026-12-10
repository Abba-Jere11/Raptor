ALTER TABLE public.vehicles
  ALTER COLUMN year DROP NOT NULL,
  ALTER COLUMN make DROP NOT NULL,
  ALTER COLUMN model DROP NOT NULL,
  ADD COLUMN vehicle_condition text CHECK (vehicle_condition IS NULL OR vehicle_condition IN ('new', 'pre_owned')),
  ADD COLUMN mileage_unit text NOT NULL DEFAULT 'mi' CHECK (mileage_unit IN ('mi', 'km')),
  ADD COLUMN horsepower integer CHECK (horsepower IS NULL OR horsepower BETWEEN 0 AND 10000),
  ADD COLUMN horsepower_unit text NOT NULL DEFAULT 'hp' CHECK (horsepower_unit IN ('hp', 'PS', 'kW')),
  ADD COLUMN torque integer CHECK (torque IS NULL OR torque BETWEEN 0 AND 100000),
  ADD COLUMN torque_unit text NOT NULL DEFAULT 'lb-ft' CHECK (torque_unit IN ('lb-ft', 'Nm')),
  ADD COLUMN specifications jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(specifications) = 'array');

ALTER TABLE public.vehicles
  ADD CONSTRAINT vehicles_public_identity_required
  CHECK (
    status NOT IN ('submitted', 'approved', 'available', 'reserved', 'sold')
    OR (year IS NOT NULL AND make IS NOT NULL AND char_length(btrim(make)) > 0
      AND model IS NOT NULL AND char_length(btrim(model)) > 0)
  );

ALTER TABLE public.vehicles DROP CONSTRAINT IF EXISTS vehicles_description_check;
ALTER TABLE public.vehicles
  ADD CONSTRAINT vehicles_description_check
  CHECK (description IS NULL OR char_length(description) <= 20000);

CREATE OR REPLACE FUNCTION public.validate_vehicle_reference_values()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  selected_make uuid;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.make IS DISTINCT FROM OLD.make OR NEW.model IS DISTINCT FROM OLD.model
     OR NEW.make_manual IS DISTINCT FROM OLD.make_manual OR NEW.model_manual IS DISTINCT FROM OLD.model_manual
     OR NEW.make_reference_id IS DISTINCT FROM OLD.make_reference_id OR NEW.model_reference_id IS DISTINCT FROM OLD.model_reference_id THEN
    IF NEW.status = 'draft' AND (coalesce(char_length(btrim(NEW.make)), 0) = 0 OR coalesce(char_length(btrim(NEW.model)), 0) = 0) THEN
      NULL;
    ELSE
      IF char_length(btrim(NEW.make)) = 0 OR char_length(NEW.make) > 120
         OR char_length(btrim(NEW.model)) = 0 OR char_length(NEW.model) > 120 THEN
        RAISE EXCEPTION 'Enter a make and model of up to 120 characters.';
      END IF;
      IF NEW.make_manual THEN
        IF NOT NEW.model_manual OR NEW.make_reference_id IS NOT NULL OR NEW.model_reference_id IS NOT NULL THEN
          RAISE EXCEPTION 'Enter the model manually for a manual make.';
        END IF;
      ELSE
        SELECT id INTO selected_make FROM form_reference_values
          WHERE category = 'make' AND active AND name = NEW.make
            AND (NEW.make_reference_id IS NULL OR id = NEW.make_reference_id);
        IF selected_make IS NULL THEN RAISE EXCEPTION 'Choose an active make.'; END IF;
        IF NEW.model_manual THEN
          IF NEW.model_reference_id IS NOT NULL THEN RAISE EXCEPTION 'A manual model cannot have a catalogue selection.'; END IF;
        ELSIF NOT EXISTS (
          SELECT 1 FROM form_reference_values WHERE category = 'model' AND active
            AND parent_id = selected_make AND name = NEW.model
            AND (NEW.model_reference_id IS NULL OR id = NEW.model_reference_id)
        ) THEN RAISE EXCEPTION 'Choose an active model belonging to that make.'; END IF;
      END IF;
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

CREATE OR REPLACE FUNCTION public.vehicles_set_slug()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.slug IS NULL OR btrim(NEW.slug) = ''
     OR (TG_OP = 'UPDATE' AND OLD.status = 'draft' AND NEW.status IN ('available', 'submitted')) THEN
    NEW.slug := vehicle_slug(NEW.year, NEW.make, NEW.model, NEW.stock_number);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE VIEW public.public_vehicles
WITH (security_barrier = true, security_invoker = false) AS
SELECT
  id, slug, stock_number, vin, year, make, model, trim, body, fuel, transmission, drivetrain,
  engine, power, exterior, interior, mileage, title_status, location, price_cents, currency,
  export_ready, status, created_at, approved_at, description, features,
  vehicle_condition, mileage_unit, horsepower, horsepower_unit, torque, torque_unit, specifications
FROM public.vehicles
WHERE is_mock = false AND status IN ('available', 'reserved', 'sold');

NOTIFY pgrst, 'reload schema';
