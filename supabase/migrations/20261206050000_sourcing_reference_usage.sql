-- Include structured enquiry references in aggregate usage without changing records.
DO $$
BEGIN
  IF to_regclass('public.enquiry_sourcing_details') IS NULL OR
     NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
       AND table_name = 'enquiry_sourcing_details' AND column_name = 'destination_port_id') OR
     to_regprocedure('public.form_reference_usage(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Apply the public enquiry readiness migration first';
  END IF;
END;
$$;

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
  IF item.category IN ('make', 'model', 'body', 'condition', 'country', 'port') THEN
    SELECT result + count(*) INTO result FROM enquiry_sourcing_details s WHERE
      CASE item.category
        WHEN 'make' THEN normalize_form_reference(s.make) = normalize_form_reference(item.name)
        WHEN 'model' THEN normalize_form_reference(s.make) = normalize_form_reference(parent_name)
          AND normalize_form_reference(s.model) = normalize_form_reference(item.name)
        WHEN 'body' THEN normalize_form_reference(s.body_style) = normalize_form_reference(item.name)
        WHEN 'condition' THEN normalize_form_reference(s.condition) = normalize_form_reference(item.name)
        WHEN 'country' THEN s.destination_country_id = item.id OR
          (s.destination_country_id IS NULL AND normalize_form_reference(s.destination_country) = normalize_form_reference(item.name))
        WHEN 'port' THEN s.destination_port_id = item.id OR
          (s.destination_port_id IS NULL AND normalize_form_reference(s.destination_country) = normalize_form_reference(parent_name)
            AND normalize_form_reference(s.destination_port) = normalize_form_reference(item.name))
      END;
  END IF;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION form_reference_usage(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION form_reference_usage(uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
