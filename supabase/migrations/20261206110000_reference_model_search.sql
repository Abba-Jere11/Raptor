-- Limit public model lookup to active models of one active make.
CREATE OR REPLACE FUNCTION public.search_active_vehicle_models(
  p_make_id uuid, p_search text DEFAULT '', p_offset integer DEFAULT 0
)
RETURNS TABLE (id uuid, name text, parent_id uuid, aliases text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_make_id IS NULL OR char_length(coalesce(p_search, '')) > 120 OR p_offset IS NULL OR p_offset < 0 OR p_offset > 10000 THEN
    RAISE EXCEPTION 'Invalid model search.';
  END IF;
  RETURN QUERY
  SELECT model.id, model.name, model.parent_id, model.aliases
  FROM public.form_reference_values AS model
  JOIN public.form_reference_values AS make ON make.id = model.parent_id
  WHERE make.id = p_make_id AND make.category = 'make' AND make.active
    AND model.category = 'model' AND model.active
    AND (position(lower(btrim(coalesce(p_search, ''))) IN lower(model.name)) > 0
      OR EXISTS (
        SELECT 1 FROM unnest(model.aliases) AS alias(value)
        WHERE position(lower(btrim(coalesce(p_search, ''))) IN lower(alias.value)) > 0
      ))
  ORDER BY model.name, model.id
  LIMIT 51 OFFSET p_offset;
END;
$$;
REVOKE ALL ON FUNCTION public.search_active_vehicle_models(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_active_vehicle_models(uuid, text, integer) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
