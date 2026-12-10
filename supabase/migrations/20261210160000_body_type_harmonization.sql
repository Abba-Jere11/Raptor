-- Preserve the raw legacy label while storing a canonical body type.
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS body_description text,
  ADD COLUMN IF NOT EXISTS body_source_value text;

CREATE OR REPLACE FUNCTION public.canonicalize_vehicle_body_type(
  p_body text,
  p_make text DEFAULT NULL,
  p_model text DEFAULT NULL,
  p_trim text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE
SET search_path = public, pg_temp
AS $$
DECLARE
  body_key text := public.normalize_form_reference(p_body);
  make_key text := public.normalize_form_reference(coalesce(p_make, ''));
  model_key text := public.normalize_form_reference(coalesce(p_model, ''));
  context_key text := public.normalize_form_reference(concat_ws(' ', p_make, p_model, p_trim));
BEGIN
  IF body_key IS NULL THEN RETURN NULL; END IF;

  IF body_key = 'convertible / roadster (2-door, 2-seater)' THEN
    IF context_key ~ '(roadster|spider|spyder)' OR
       (make_key = 'mercedes-benz (mercedes-maybach)' AND model_key = 'sl 680') THEN
      RETURN 'Roadster';
    END IF;
    IF context_key ~ '(convertible|cabriolet)' THEN RETURN 'Convertible'; END IF;
    RETURN NULL;
  END IF;

  IF body_key = 'people carrier' THEN
    IF context_key LIKE '%minivan%' THEN RETURN 'Minivan'; END IF;
    IF context_key LIKE '%mpv%' THEN RETURN 'MPV'; END IF;
    RETURN NULL;
  END IF;

  IF body_key = 'ute' THEN
    IF context_key ~ '(coupe utility|coupe ute|el camino|brat|holden ute|commodore ute|falcon ute)' THEN
      RETURN 'Coupe Utility';
    END IF;
    RETURN 'Pickup Truck';
  END IF;

  RETURN CASE body_key
    WHEN 'sedan' THEN 'Sedan'
    WHEN 'saloon' THEN 'Sedan'
    WHEN 'coupe' THEN 'Coupe'
    WHEN 'coupe / 2-door' THEN 'Coupe'
    WHEN 'suv' THEN 'SUV'
    WHEN 'suv (5-door high-performance super suv)' THEN 'SUV'
    WHEN 'suv (5-door luxury performance suv)' THEN 'SUV'
    WHEN 'suv (5-door luxury suv)' THEN 'SUV'
    WHEN 'suv coupe' THEN 'SUV Coupe'
    WHEN 'suv / coupe' THEN 'SUV Coupe'
    WHEN 'suv coupe (4-door luxury performance coupe suv)' THEN 'SUV Coupe'
    WHEN 'crossover' THEN 'Crossover'
    WHEN 'cuv' THEN 'Crossover'
    WHEN 'hatchback' THEN 'Hatchback'
    WHEN 'liftback' THEN 'Liftback'
    WHEN 'fastback' THEN 'Fastback'
    WHEN 'convertible' THEN 'Convertible'
    WHEN 'cabriolet' THEN 'Convertible'
    WHEN 'roadster' THEN 'Roadster'
    WHEN 'spider' THEN 'Roadster'
    WHEN 'spyder' THEN 'Roadster'
    WHEN 'targa' THEN 'Targa'
    WHEN 'station wagon' THEN 'Station Wagon'
    WHEN 'estate' THEN 'Station Wagon'
    WHEN 'wagon' THEN 'Station Wagon'
    WHEN 'touring' THEN 'Station Wagon'
    WHEN 'avant' THEN 'Station Wagon'
    WHEN 'shooting brake' THEN 'Shooting Brake'
    WHEN 'pickup truck' THEN 'Pickup Truck'
    WHEN 'coupe utility' THEN 'Coupe Utility'
    WHEN 'van' THEN 'Van'
    WHEN 'panel van' THEN 'Van'
    WHEN 'cargo van' THEN 'Van'
    WHEN 'minivan' THEN 'Minivan'
    WHEN 'mpv' THEN 'MPV'
    WHEN 'limousine' THEN 'Limousine'
    WHEN 'hardtop' THEN 'Hardtop'
    WHEN 'microcar' THEN 'Microcar'
    WHEN 'campervan' THEN 'Campervan'
    WHEN 'others' THEN 'Others'
    ELSE NULL
  END;
END;
$$;

DO $$
DECLARE
  unmatched text;
BEGIN
  SELECT string_agg(format('%s (%s %s)', body, coalesce(make, ''), coalesce(model, '')), '; ')
  INTO unmatched
  FROM (
    SELECT DISTINCT v.body, v.make, v.model
    FROM public.vehicles v
    WHERE v.body IS NOT NULL
      AND public.canonicalize_vehicle_body_type(v.body, v.make, v.model, v.trim) IS NULL
    ORDER BY v.body, v.make, v.model
    LIMIT 20
  ) unresolved;
  IF unmatched IS NOT NULL THEN
    RAISE EXCEPTION 'Classify these vehicle body types before migrating: %', unmatched;
  END IF;
END;
$$;

WITH canonical(name, aliases) AS (
  VALUES
    ('Sedan', ARRAY['Saloon']::text[]),
    ('Coupe', ARRAY['Coupe / 2-Door']::text[]),
    ('SUV', ARRAY[
      'SUV (5-Door High-Performance Super SUV)',
      'SUV (5-Door Luxury Performance SUV)',
      'SUV (5-Door Luxury SUV)'
    ]::text[]),
    ('SUV Coupe', ARRAY[
      'SUV / Coupe',
      'SUV Coupe (4-Door Luxury Performance Coupe SUV)'
    ]::text[]),
    ('Crossover', ARRAY['CUV']::text[]),
    ('Hatchback', ARRAY[]::text[]),
    ('Liftback', ARRAY[]::text[]),
    ('Fastback', ARRAY[]::text[]),
    ('Convertible', ARRAY['Cabriolet']::text[]),
    ('Roadster', ARRAY['Spider', 'Spyder']::text[]),
    ('Targa', ARRAY[]::text[]),
    ('Station Wagon', ARRAY['Estate', 'Wagon', 'Touring', 'Avant']::text[]),
    ('Shooting Brake', ARRAY[]::text[]),
    ('Pickup Truck', ARRAY['Ute']::text[]),
    ('Coupe Utility', ARRAY['Ute']::text[]),
    ('Van', ARRAY['Panel Van', 'Cargo Van']::text[]),
    ('Minivan', ARRAY['People Carrier']::text[]),
    ('MPV', ARRAY['People Carrier']::text[]),
    ('Limousine', ARRAY[]::text[]),
    ('Hardtop', ARRAY[]::text[]),
    ('Microcar', ARRAY[]::text[]),
    ('Campervan', ARRAY[]::text[]),
    ('Others', ARRAY[]::text[])
)
INSERT INTO public.form_reference_values (category, name, active, aliases)
SELECT 'body', name, true, aliases FROM canonical
ON CONFLICT DO NOTHING;

WITH canonical(name, aliases) AS (
  VALUES
    ('Sedan', ARRAY['Saloon']::text[]),
    ('Coupe', ARRAY['Coupe / 2-Door']::text[]),
    ('SUV', ARRAY[
      'SUV (5-Door High-Performance Super SUV)',
      'SUV (5-Door Luxury Performance SUV)',
      'SUV (5-Door Luxury SUV)'
    ]::text[]),
    ('SUV Coupe', ARRAY[
      'SUV / Coupe',
      'SUV Coupe (4-Door Luxury Performance Coupe SUV)'
    ]::text[]),
    ('Crossover', ARRAY['CUV']::text[]),
    ('Hatchback', ARRAY[]::text[]),
    ('Liftback', ARRAY[]::text[]),
    ('Fastback', ARRAY[]::text[]),
    ('Convertible', ARRAY['Cabriolet']::text[]),
    ('Roadster', ARRAY['Spider', 'Spyder']::text[]),
    ('Targa', ARRAY[]::text[]),
    ('Station Wagon', ARRAY['Estate', 'Wagon', 'Touring', 'Avant']::text[]),
    ('Shooting Brake', ARRAY[]::text[]),
    ('Pickup Truck', ARRAY['Ute']::text[]),
    ('Coupe Utility', ARRAY['Ute']::text[]),
    ('Van', ARRAY['Panel Van', 'Cargo Van']::text[]),
    ('Minivan', ARRAY['People Carrier']::text[]),
    ('MPV', ARRAY['People Carrier']::text[]),
    ('Limousine', ARRAY[]::text[]),
    ('Hardtop', ARRAY[]::text[]),
    ('Microcar', ARRAY[]::text[]),
    ('Campervan', ARRAY[]::text[]),
    ('Others', ARRAY[]::text[])
)
UPDATE public.form_reference_values r
SET active = true,
    aliases = (
      SELECT coalesce(array_agg(DISTINCT value ORDER BY value), ARRAY[]::text[])
      FROM unnest(r.aliases || canonical.aliases) AS aliases(value)
    )
FROM canonical
WHERE r.category = 'body'
  AND public.normalize_form_reference(r.name) = public.normalize_form_reference(canonical.name);

UPDATE public.vehicles v
SET body_source_value = coalesce(v.body_source_value, v.body),
    body = mapped.canonical
FROM (
  SELECT id, public.canonicalize_vehicle_body_type(body, make, model, trim) AS canonical
  FROM public.vehicles
  WHERE body IS NOT NULL
) mapped
WHERE v.id = mapped.id
  AND v.body IS DISTINCT FROM mapped.canonical;

UPDATE public.form_reference_values
SET active = false
WHERE category = 'body'
  AND active
  AND name NOT IN (
    'Sedan', 'Coupe', 'SUV', 'SUV Coupe', 'Crossover', 'Hatchback', 'Liftback',
    'Fastback', 'Convertible', 'Roadster', 'Targa', 'Station Wagon', 'Shooting Brake',
    'Pickup Truck', 'Coupe Utility', 'Van', 'Minivan', 'MPV', 'Limousine', 'Hardtop',
    'Microcar', 'Campervan', 'Others'
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.vehicles'::regclass
      AND conname = 'vehicles_body_description_check'
  ) THEN
    ALTER TABLE public.vehicles
      ADD CONSTRAINT vehicles_body_description_check
      CHECK (
        body_description IS NULL
        OR (body = 'Others' AND char_length(btrim(body_description)) BETWEEN 1 AND 120)
      );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_canonical_body_reference()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.category = 'body' AND NEW.active AND NEW.name NOT IN (
    'Sedan', 'Coupe', 'SUV', 'SUV Coupe', 'Crossover', 'Hatchback', 'Liftback',
    'Fastback', 'Convertible', 'Roadster', 'Targa', 'Station Wagon', 'Shooting Brake',
    'Pickup Truck', 'Coupe Utility', 'Van', 'Minivan', 'MPV', 'Limousine', 'Hardtop',
    'Microcar', 'Campervan', 'Others'
  ) THEN
    RAISE EXCEPTION 'Only canonical body types may be active reference values.';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.category = 'body'
     AND OLD.name IN (
       'Sedan', 'Coupe', 'SUV', 'SUV Coupe', 'Crossover', 'Hatchback', 'Liftback',
       'Fastback', 'Convertible', 'Roadster', 'Targa', 'Station Wagon', 'Shooting Brake',
       'Pickup Truck', 'Coupe Utility', 'Van', 'Minivan', 'MPV', 'Limousine', 'Hardtop',
       'Microcar', 'Campervan', 'Others'
     )
     AND (NEW.name IS DISTINCT FROM OLD.name OR NOT NEW.active) THEN
    RAISE EXCEPTION 'Canonical body types cannot be renamed or deactivated.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS form_reference_body_standard_guard ON public.form_reference_values;
CREATE TRIGGER form_reference_body_standard_guard
  BEFORE INSERT OR UPDATE OF category, name, active ON public.form_reference_values
  FOR EACH ROW EXECUTE FUNCTION public.validate_canonical_body_reference();

CREATE OR REPLACE FUNCTION public.validate_vehicle_body_type()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  canonical text;
BEGIN
  canonical := public.canonicalize_vehicle_body_type(NEW.body, NEW.make, NEW.model, NEW.trim);
  IF NEW.body IS NOT NULL AND canonical IS NULL THEN
    RAISE EXCEPTION 'Choose a canonical body type. Resolve ambiguous aliases using the vehicle classification.';
  END IF;
  IF NEW.body IS NOT NULL AND canonical IS DISTINCT FROM NEW.body THEN
    NEW.body_source_value := coalesce(NEW.body_source_value, NEW.body);
    NEW.body := canonical;
  END IF;

  IF NEW.body = 'Others' THEN
    IF nullif(btrim(NEW.body_description), '') IS NULL THEN
      RAISE EXCEPTION 'Enter a description when Others is selected.';
    END IF;
    IF char_length(btrim(NEW.body_description)) > 120 THEN
      RAISE EXCEPTION 'Keep the body type description to 120 characters or fewer.';
    END IF;
  ELSIF NEW.body_description IS NOT NULL AND btrim(NEW.body_description) <> '' THEN
    RAISE EXCEPTION 'A manual body type description is only allowed when Others is selected.';
  END IF;

  IF NEW.body IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.form_reference_values
    WHERE category = 'body' AND active AND name = NEW.body
  ) THEN
    RAISE EXCEPTION 'Choose an active canonical body type.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vehicles_body_type_guard ON public.vehicles;
CREATE TRIGGER vehicles_body_type_guard
  BEFORE INSERT OR UPDATE OF make, model, trim, body, body_description ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.validate_vehicle_body_type();

CREATE INDEX IF NOT EXISTS vehicles_body_type_idx
  ON public.vehicles (body)
  WHERE is_mock = false AND status IN ('available', 'reserved', 'sold');

CREATE OR REPLACE VIEW public.public_vehicles
WITH (security_barrier = true, security_invoker = false) AS
SELECT
  id, slug, stock_number, vin, year, make, model, trim, body, fuel, transmission, drivetrain,
  engine, power, exterior, interior, mileage, title_status, location, price_cents, currency,
  export_ready, status, created_at, approved_at, description, features,
  vehicle_condition, mileage_unit, horsepower, horsepower_unit, torque, torque_unit, specifications,
  body_description
FROM public.vehicles
WHERE is_mock = false AND status IN ('available', 'reserved', 'sold');

REVOKE ALL ON FUNCTION public.canonicalize_vehicle_body_type(text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_canonical_body_reference(), public.validate_vehicle_body_type() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
