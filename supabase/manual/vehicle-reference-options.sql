-- Review-only script for activating vehicle specification references.
-- This file is intentionally outside migrations and configured seed paths.
-- Do not apply it until the diagnostic results and values have been reviewed.

BEGIN;

DO $$
DECLARE
  unique_index_valid boolean;
BEGIN
  IF to_regclass('public.form_reference_values') IS NULL
     OR obj_description(to_regclass('public.form_reference_values'), 'pg_class')
       IS DISTINCT FROM 'Raptors form reference catalogue v1' THEN
    RAISE EXCEPTION 'Expected the Raptors form reference catalogue; review the target database before applying this script';
  END IF;

  SELECT i.indisunique AND i.indisvalid AND i.indisready
  INTO unique_index_valid
  FROM pg_index AS i
  WHERE i.indexrelid = to_regclass('public.form_reference_values_unique_name');

  IF NOT coalesce(unique_index_valid, false) THEN
    RAISE EXCEPTION 'Expected a valid form_reference_values_unique_name index; review the target database before applying this script';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.form_reference_values
    WHERE category IN ('fuel', 'transmission', 'drivetrain')
    GROUP BY category, parent_id, public.normalize_form_reference(name)
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Normalized duplicate reference names exist; inspect vehicle-reference-options-diagnostics.sql before applying';
  END IF;

  IF EXISTS (
    WITH desired(category, name) AS (
      VALUES
        ('fuel', 'Petrol'), ('fuel', 'Diesel'), ('fuel', 'Hybrid'),
        ('fuel', 'Plug-in Hybrid (PHEV)'), ('fuel', 'Electric'), ('fuel', 'LPG'), ('fuel', 'CNG'),
        ('transmission', 'Automatic'), ('transmission', 'Manual'), ('transmission', 'CVT'), ('transmission', 'DCT'),
        ('drivetrain', 'FWD'), ('drivetrain', 'RWD'), ('drivetrain', 'AWD'), ('drivetrain', '4WD')
    )
    SELECT 1
    FROM desired
    JOIN public.form_reference_values AS reference
      ON reference.category = desired.category
      AND reference.parent_id IS NULL
      AND public.normalize_form_reference(reference.name) = public.normalize_form_reference(desired.name)
    WHERE reference.name IS DISTINCT FROM desired.name
  ) THEN
    RAISE EXCEPTION 'A normalized match has a different spelling; review it before activating canonical values';
  END IF;

  IF EXISTS (
    WITH desired(category, name) AS (
      VALUES
        ('fuel', 'Petrol'), ('fuel', 'Diesel'), ('fuel', 'Hybrid'),
        ('fuel', 'Plug-in Hybrid (PHEV)'), ('fuel', 'Electric'), ('fuel', 'LPG'), ('fuel', 'CNG'),
        ('transmission', 'Automatic'), ('transmission', 'Manual'), ('transmission', 'CVT'), ('transmission', 'DCT'),
        ('drivetrain', 'FWD'), ('drivetrain', 'RWD'), ('drivetrain', 'AWD'), ('drivetrain', '4WD')
    ),
    aliases AS (
      SELECT reference.id, reference.category, reference.name,
             public.normalize_form_reference(alias.value) AS alias_name
      FROM public.form_reference_values AS reference
      CROSS JOIN LATERAL unnest(reference.aliases) AS alias(value)
      WHERE reference.category IN ('fuel', 'transmission', 'drivetrain')
    )
    SELECT 1
    FROM desired
    JOIN aliases
      ON aliases.category = desired.category
      AND aliases.alias_name = public.normalize_form_reference(desired.name)
    WHERE public.normalize_form_reference(aliases.name) <> public.normalize_form_reference(desired.name)
  ) THEN
    RAISE EXCEPTION 'A desired canonical value is already used as another reference alias; inspect diagnostics before applying';
  END IF;
END;
$$;

WITH desired(category, name) AS (
  VALUES
    ('fuel', 'Petrol'),
    ('fuel', 'Diesel'),
    ('fuel', 'Hybrid'),
    ('fuel', 'Plug-in Hybrid (PHEV)'),
    ('fuel', 'Electric'),
    ('fuel', 'LPG'),
    ('fuel', 'CNG'),
    ('transmission', 'Automatic'),
    ('transmission', 'Manual'),
    ('transmission', 'CVT'),
    ('transmission', 'DCT'),
    ('drivetrain', 'FWD'),
    ('drivetrain', 'RWD'),
    ('drivetrain', 'AWD'),
    ('drivetrain', '4WD')
)
INSERT INTO public.form_reference_values AS target (category, name, parent_id, active)
SELECT category, name, NULL, true
FROM desired
ON CONFLICT (
  category,
  (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)),
  (public.normalize_form_reference(name))
)
DO UPDATE
SET active = true
WHERE target.active IS DISTINCT FROM true;

DO $$
BEGIN
  IF EXISTS (
    WITH desired(category, name) AS (
      VALUES
        ('fuel', 'Petrol'), ('fuel', 'Diesel'), ('fuel', 'Hybrid'),
        ('fuel', 'Plug-in Hybrid (PHEV)'), ('fuel', 'Electric'), ('fuel', 'LPG'), ('fuel', 'CNG'),
        ('transmission', 'Automatic'), ('transmission', 'Manual'), ('transmission', 'CVT'), ('transmission', 'DCT'),
        ('drivetrain', 'FWD'), ('drivetrain', 'RWD'), ('drivetrain', 'AWD'), ('drivetrain', '4WD')
    )
    SELECT desired.category, desired.name
    FROM desired
    LEFT JOIN public.form_reference_values AS reference
      ON reference.category = desired.category
      AND reference.parent_id IS NULL
      AND public.normalize_form_reference(reference.name) = public.normalize_form_reference(desired.name)
    GROUP BY desired.category, desired.name
    HAVING count(reference.id) <> 1
       OR count(reference.id) FILTER (WHERE reference.active) <> 1
       OR count(reference.id) FILTER (WHERE reference.name = desired.name) <> 1
  ) THEN
    RAISE EXCEPTION 'Post-activation verification failed; the transaction will be rolled back';
  END IF;
END;
$$;

WITH desired(category, name) AS (
  VALUES
    ('fuel', 'Petrol'), ('fuel', 'Diesel'), ('fuel', 'Hybrid'),
    ('fuel', 'Plug-in Hybrid (PHEV)'), ('fuel', 'Electric'), ('fuel', 'LPG'), ('fuel', 'CNG'),
    ('transmission', 'Automatic'), ('transmission', 'Manual'), ('transmission', 'CVT'), ('transmission', 'DCT'),
    ('drivetrain', 'FWD'), ('drivetrain', 'RWD'), ('drivetrain', 'AWD'), ('drivetrain', '4WD')
)
SELECT desired.category, desired.name AS canonical_name, reference.id, reference.active, reference.parent_id
FROM desired
JOIN public.form_reference_values AS reference
  ON reference.category = desired.category
  AND reference.parent_id IS NULL
  AND public.normalize_form_reference(reference.name) = public.normalize_form_reference(desired.name)
ORDER BY desired.category, desired.name;

COMMIT;
