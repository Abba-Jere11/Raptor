-- Keep submitted identity text on the vehicle and keep manual values separate
-- from the shared catalogue. Existing vehicles are not rewritten.
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS make_manual boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS model_manual boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS make_reference_id uuid REFERENCES public.form_reference_values(id),
  ADD COLUMN IF NOT EXISTS model_reference_id uuid REFERENCES public.form_reference_values(id);

CREATE INDEX IF NOT EXISTS vehicles_make_reference_idx ON public.vehicles (make_reference_id);
CREATE INDEX IF NOT EXISTS vehicles_model_reference_idx ON public.vehicles (model_reference_id);

CREATE OR REPLACE FUNCTION public.validate_vehicle_reference_values()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  selected_make uuid;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.make IS DISTINCT FROM OLD.make OR NEW.model IS DISTINCT FROM OLD.model
     OR NEW.make_manual IS DISTINCT FROM OLD.make_manual OR NEW.model_manual IS DISTINCT FROM OLD.model_manual
     OR NEW.make_reference_id IS DISTINCT FROM OLD.make_reference_id OR NEW.model_reference_id IS DISTINCT FROM OLD.model_reference_id THEN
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

DROP TRIGGER IF EXISTS vehicles_reference_guard ON public.vehicles;
CREATE TRIGGER vehicles_reference_guard
  BEFORE INSERT OR UPDATE OF make, model, make_manual, model_manual, make_reference_id, model_reference_id, body, fuel, transmission, drivetrain
  ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.validate_vehicle_reference_values();

CREATE OR REPLACE FUNCTION public.vehicle_reference_approval_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.status IN ('approved', 'available', 'reserved')
     AND auth_role() IS DISTINCT FROM 'ceo'
     AND current_setting('raptors.allow_consequential_edit', true) IS DISTINCT FROM 'on'
     AND (NEW.make_manual IS DISTINCT FROM OLD.make_manual OR NEW.model_manual IS DISTINCT FROM OLD.model_manual
       OR NEW.make_reference_id IS DISTINCT FROM OLD.make_reference_id OR NEW.model_reference_id IS DISTINCT FROM OLD.model_reference_id) THEN
    RAISE EXCEPTION 'consequential fields require a CEO approval request';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS vehicle_reference_approval_guard ON public.vehicles;
CREATE TRIGGER vehicle_reference_approval_guard BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.vehicle_reference_approval_guard();

CREATE OR REPLACE FUNCTION public.approve_vehicle_change(p_id uuid)
RETURNS public.vehicles LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a approval_requests;
  v vehicles;
  p jsonb;
BEGIN
  IF NOT is_aal2() OR auth_role() IS DISTINCT FROM 'ceo' THEN
    RAISE EXCEPTION 'only the CEO can approve a vehicle change';
  END IF;
  SELECT * INTO a FROM approval_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR a.type IS DISTINCT FROM 'vehicle_change' OR a.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'no pending vehicle change with that id';
  END IF;
  p := a.payload;
  PERFORM set_config('raptors.allow_consequential_edit', 'on', true);
  UPDATE vehicles SET
    price_cents = CASE WHEN p ? 'price_cents' THEN (p ->> 'price_cents')::bigint ELSE price_cents END,
    vin = CASE WHEN p ? 'vin' THEN p ->> 'vin' ELSE vin END,
    year = CASE WHEN p ? 'year' THEN (p ->> 'year')::integer ELSE year END,
    make = CASE WHEN p ? 'make' THEN p ->> 'make' ELSE make END,
    model = CASE WHEN p ? 'model' THEN p ->> 'model' ELSE model END,
    make_manual = CASE WHEN p ? 'make_manual' THEN (p ->> 'make_manual')::boolean WHEN p ? 'make' THEN false ELSE make_manual END,
    model_manual = CASE WHEN p ? 'model_manual' THEN (p ->> 'model_manual')::boolean WHEN p ? 'make' OR p ? 'model' THEN false ELSE model_manual END,
    make_reference_id = CASE WHEN p ? 'make_reference_id' THEN (p ->> 'make_reference_id')::uuid WHEN p ? 'make' THEN NULL ELSE make_reference_id END,
    model_reference_id = CASE WHEN p ? 'model_reference_id' THEN (p ->> 'model_reference_id')::uuid WHEN p ? 'make' OR p ? 'model' THEN NULL ELSE model_reference_id END,
    description = CASE WHEN p ? 'description' THEN nullif(trim(p ->> 'description'), '') ELSE description END,
    features = CASE WHEN p ? 'features' THEN ARRAY(SELECT jsonb_array_elements_text(p -> 'features')) ELSE features END
  WHERE id = a.vehicle_id RETURNING * INTO v;
  PERFORM set_config('raptors.allow_consequential_edit', 'off', true);
  UPDATE approval_requests SET status = 'approved', decided_by = auth.uid(), decided_at = now() WHERE id = p_id;
  RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION public.validate_vehicle_reference_values(), public.vehicle_reference_approval_guard() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
