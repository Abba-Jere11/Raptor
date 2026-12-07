-- Historical vehicle and destination text remains unchanged. Imported values
-- are inactive until reviewed; ambiguous case/whitespace variants are skipped.
DO $$
BEGIN
  IF to_regclass('public.form_reference_values') IS NOT NULL
     AND obj_description(to_regclass('public.form_reference_values'), 'pg_class') IS DISTINCT FROM 'Raptors form reference catalogue v1' THEN
    RAISE EXCEPTION 'form_reference_values already exists with an unknown definition; review before continuing';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION normalize_form_reference(value text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$ SELECT lower(btrim(regexp_replace(value, '\s+', ' ', 'g'))) $$;

CREATE TABLE IF NOT EXISTS form_reference_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN (
    'make', 'model', 'body', 'fuel', 'transmission', 'drivetrain',
    'condition', 'country', 'port', 'shipping_method'
  )),
  name text NOT NULL CHECK (char_length(name) <= 120 AND normalize_form_reference(name) <> ''),
  parent_id uuid,
  parent_category text GENERATED ALWAYS AS (
    CASE category WHEN 'model' THEN 'make' WHEN 'port' THEN 'country' ELSE NULL END
  ) STORED,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, category),
  CHECK ((parent_id IS NULL) = (parent_category IS NULL)),
  FOREIGN KEY (parent_id, parent_category) REFERENCES form_reference_values (id, category) ON DELETE RESTRICT
);
COMMENT ON TABLE form_reference_values IS 'Raptors form reference catalogue v1';

CREATE UNIQUE INDEX IF NOT EXISTS form_reference_values_unique_name
  ON form_reference_values (category, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), normalize_form_reference(name));
CREATE INDEX IF NOT EXISTS form_reference_values_parent_idx ON form_reference_values (parent_id);

ALTER TABLE form_reference_values ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON form_reference_values FROM PUBLIC, anon, authenticated;
GRANT SELECT ON form_reference_values TO anon, authenticated;
GRANT INSERT, UPDATE ON form_reference_values TO authenticated;
GRANT ALL ON form_reference_values TO service_role;

DROP POLICY IF EXISTS form_reference_public_select ON form_reference_values;
CREATE POLICY form_reference_public_select ON form_reference_values
  FOR SELECT TO anon USING (active);
DROP POLICY IF EXISTS form_reference_staff_select ON form_reference_values;
CREATE POLICY form_reference_staff_select ON form_reference_values
  FOR SELECT TO authenticated USING (is_aal2() AND is_active_staff());
DROP POLICY IF EXISTS form_reference_staff_insert ON form_reference_values;
CREATE POLICY form_reference_staff_insert ON form_reference_values
  FOR INSERT TO authenticated WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));
DROP POLICY IF EXISTS form_reference_staff_update ON form_reference_values;
CREATE POLICY form_reference_staff_update ON form_reference_values
  FOR UPDATE TO authenticated USING (is_aal2() AND auth_role() IN ('ceo', 'administrator'))
  WITH CHECK (is_aal2() AND auth_role() IN ('ceo', 'administrator'));

WITH source(category, name) AS (
  SELECT 'make', make FROM vehicles
  UNION ALL SELECT 'body', body FROM vehicles
  UNION ALL SELECT 'fuel', fuel FROM vehicles
  UNION ALL SELECT 'transmission', transmission FROM vehicles
  UNION ALL SELECT 'drivetrain', drivetrain FROM vehicles
  UNION ALL SELECT 'country', country FROM destinations
), candidates AS (
  SELECT category, min(btrim(name)) AS name
  FROM source
  WHERE name IS NOT NULL AND char_length(btrim(name)) BETWEEN 1 AND 120
  GROUP BY category, normalize_form_reference(name)
  HAVING count(DISTINCT btrim(name)) = 1
)
INSERT INTO form_reference_values (category, name, active)
SELECT category, name, false FROM candidates
ON CONFLICT DO NOTHING;

WITH source AS (
  SELECT parent.id AS parent_id, v.model AS name
  FROM vehicles v
  JOIN form_reference_values parent
    ON parent.category = 'make' AND normalize_form_reference(parent.name) = normalize_form_reference(v.make)
  WHERE v.model IS NOT NULL AND char_length(btrim(v.model)) BETWEEN 1 AND 120
), candidates AS (
  SELECT parent_id, min(btrim(name)) AS name
  FROM source
  GROUP BY parent_id, normalize_form_reference(name)
  HAVING count(DISTINCT btrim(name)) = 1
)
INSERT INTO form_reference_values (category, parent_id, name, active)
SELECT 'model', parent_id, name, false FROM candidates
ON CONFLICT DO NOTHING;

WITH source AS (
  SELECT parent.id AS parent_id, d.port AS name
  FROM destinations d
  JOIN form_reference_values parent
    ON parent.category = 'country' AND normalize_form_reference(parent.name) = normalize_form_reference(d.country)
  WHERE char_length(btrim(d.port)) BETWEEN 1 AND 120
), candidates AS (
  SELECT parent_id, min(btrim(name)) AS name
  FROM source
  GROUP BY parent_id, normalize_form_reference(name)
  HAVING count(DISTINCT btrim(name)) = 1
)
INSERT INTO form_reference_values (category, parent_id, name, active)
SELECT 'port', parent_id, name, false FROM candidates
ON CONFLICT DO NOTHING;

INSERT INTO form_reference_values (category, name, active)
VALUES ('condition', 'New', true), ('condition', 'Pre-owned', true),
       ('shipping_method', 'Container', true), ('shipping_method', 'RoRo', true)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION form_reference_usage(p_id uuid)
RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item form_reference_values;
  parent_name text;
  result bigint;
BEGIN
  IF is_aal2() IS NOT TRUE OR coalesce(auth_role() IN ('ceo', 'administrator'), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'only the CEO or Administrator can inspect reference usage';
  END IF;
  SELECT * INTO STRICT item FROM form_reference_values WHERE id = p_id;
  SELECT name INTO parent_name FROM form_reference_values WHERE id = item.parent_id;
  SELECT count(*) INTO result FROM form_reference_values WHERE parent_id = item.id;
  IF item.category IN ('make', 'model', 'body', 'fuel', 'transmission', 'drivetrain') THEN
    SELECT result + count(*) INTO result FROM vehicles v WHERE
      CASE item.category
        WHEN 'make' THEN normalize_form_reference(v.make) = normalize_form_reference(item.name)
        WHEN 'model' THEN normalize_form_reference(v.make) = normalize_form_reference(parent_name)
          AND normalize_form_reference(v.model) = normalize_form_reference(item.name)
        WHEN 'body' THEN normalize_form_reference(v.body) = normalize_form_reference(item.name)
        WHEN 'fuel' THEN normalize_form_reference(v.fuel) = normalize_form_reference(item.name)
        WHEN 'transmission' THEN normalize_form_reference(v.transmission) = normalize_form_reference(item.name)
        WHEN 'drivetrain' THEN normalize_form_reference(v.drivetrain) = normalize_form_reference(item.name)
      END;
  ELSIF item.category IN ('country', 'port') THEN
    SELECT result + count(*) INTO result FROM destinations d WHERE
      CASE item.category
        WHEN 'country' THEN normalize_form_reference(d.country) = normalize_form_reference(item.name)
        WHEN 'port' THEN normalize_form_reference(d.country) = normalize_form_reference(parent_name)
          AND normalize_form_reference(d.port) = normalize_form_reference(item.name)
      END;
  END IF;
  IF item.category = 'shipping_method' THEN
    SELECT result + (SELECT count(*) FROM destination_rates WHERE normalize_form_reference(method) = normalize_form_reference(item.name))
      + (SELECT count(*) FROM shipments WHERE normalize_form_reference(method) = normalize_form_reference(item.name))
    INTO result;
  END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION form_reference_usage(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION form_reference_usage(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION form_reference_usage_all()
RETURNS TABLE (id uuid, usage_count bigint)
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF is_aal2() IS NOT TRUE OR coalesce(auth_role() IN ('ceo', 'administrator'), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'only the CEO or Administrator can inspect reference usage';
  END IF;
  RETURN QUERY SELECT r.id, form_reference_usage(r.id) FROM form_reference_values r;
END;
$$;
REVOKE ALL ON FUNCTION form_reference_usage_all() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION form_reference_usage_all() TO authenticated;

CREATE OR REPLACE FUNCTION form_reference_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.category IS DISTINCT FROM OLD.category OR NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN
      RAISE EXCEPTION 'a reference identity, category or relationship cannot be changed';
    END IF;
    IF NEW.name IS DISTINCT FROM OLD.name AND form_reference_usage(OLD.id) > 0 THEN
      RAISE EXCEPTION 'this value is in use; preserve it and add a new value instead';
    END IF;
    IF OLD.active AND NOT NEW.active AND EXISTS (
      SELECT 1 FROM form_reference_values WHERE parent_id = OLD.id AND active
    ) THEN
      RAISE EXCEPTION 'deactivate dependent values first';
    END IF;
  END IF;
  IF NEW.active AND NEW.parent_id IS NOT NULL THEN
    PERFORM 1 FROM form_reference_values WHERE id = NEW.parent_id AND active FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'activate the parent value first';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS form_reference_values_guard ON form_reference_values;
CREATE TRIGGER form_reference_values_guard BEFORE INSERT OR UPDATE ON form_reference_values
  FOR EACH ROW EXECUTE FUNCTION form_reference_guard();
DROP TRIGGER IF EXISTS form_reference_values_audit ON form_reference_values;
CREATE TRIGGER form_reference_values_audit AFTER INSERT OR UPDATE ON form_reference_values
  FOR EACH ROW EXECUTE FUNCTION audit_row();

NOTIFY pgrst, 'reload schema';
