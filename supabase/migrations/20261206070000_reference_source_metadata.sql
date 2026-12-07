-- Preserve source identities without replacing existing reference IDs or labels.
ALTER TABLE public.form_reference_values
  ADD COLUMN IF NOT EXISTS source_key text,
  ADD COLUMN IF NOT EXISTS aliases text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS form_reference_values_source_key
  ON public.form_reference_values (category, source_key)
  WHERE source_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.import_reference_catalogue(p_values jsonb)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  item jsonb;
  existing public.form_reference_values;
  parent public.form_reference_values;
  item_category text;
  item_key text;
  item_name text;
  item_aliases text[];
  item_metadata jsonb;
BEGIN
  IF jsonb_typeof(p_values) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'reference import must be an array';
  END IF;
  LOCK TABLE public.form_reference_values IN SHARE ROW EXCLUSIVE MODE;
  FOR item IN SELECT value FROM jsonb_array_elements(p_values) LOOP
    item_category := item->>'category';
    item_key := item->>'source_key';
    item_name := item->>'name';
    item_metadata := coalesce(item->'metadata', '{}'::jsonb);
    IF item_category NOT IN ('make', 'model', 'country', 'port') OR
       nullif(item_key, '') IS NULL OR nullif(btrim(item_name), '') IS NULL OR
       jsonb_typeof(item->'aliases') IS DISTINCT FROM 'array' OR
       jsonb_typeof(item_metadata) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'invalid reference import row';
    END IF;
    SELECT coalesce(array_agg(value), '{}') INTO item_aliases
      FROM jsonb_array_elements_text(item->'aliases') AS a(value);
    parent := NULL;
    IF item_category IN ('model', 'port') THEN
      SELECT * INTO parent FROM public.form_reference_values
      WHERE category = CASE item_category WHEN 'model' THEN 'make' ELSE 'country' END
        AND source_key = item->>'parent_source_key';
      IF NOT FOUND THEN RAISE EXCEPTION 'missing parent for %', item_key; END IF;
    END IF;
    SELECT * INTO existing FROM public.form_reference_values
      WHERE category = item_category AND source_key = item_key;
    IF FOUND THEN
      IF existing.parent_id IS DISTINCT FROM parent.id THEN
        RAISE EXCEPTION 'source identity % has a different parent', item_key;
      END IF;
    ELSE
      SELECT * INTO existing FROM public.form_reference_values
        WHERE category = item_category AND parent_id IS NOT DISTINCT FROM parent.id
          AND normalize_form_reference(name) = normalize_form_reference(item_name);
      IF FOUND AND existing.source_key IS NOT NULL THEN
        RAISE EXCEPTION 'source identity % conflicts with existing identity %', item_key, existing.source_key;
      END IF;
      IF FOUND AND existing.name IS DISTINCT FROM item_name THEN
        RAISE EXCEPTION 'source identity % conflicts with existing spelling %; reconcile it before importing', item_key, existing.name;
      END IF;
    END IF;
    IF existing.id IS NULL THEN
      INSERT INTO public.form_reference_values (category, name, parent_id, active, source_key, aliases, source_metadata)
      VALUES (item_category, item_name, parent.id, coalesce(parent.active, true), item_key, item_aliases, item_metadata);
    ELSE
      SELECT coalesce(array_agg(DISTINCT value ORDER BY value), '{}') INTO item_aliases
        FROM unnest(existing.aliases || item_aliases) AS a(value);
      IF existing.source_key IS DISTINCT FROM item_key OR existing.aliases IS DISTINCT FROM item_aliases
         OR existing.source_metadata IS DISTINCT FROM item_metadata OR (existing.source_key IS NULL AND NOT existing.active) THEN
        UPDATE public.form_reference_values SET source_key = item_key, aliases = item_aliases, source_metadata = item_metadata,
          active = CASE WHEN existing.source_key IS NULL THEN true ELSE existing.active END
        WHERE id = existing.id;
      END IF;
    END IF;
    existing := NULL;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.import_reference_catalogue(jsonb) FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';
