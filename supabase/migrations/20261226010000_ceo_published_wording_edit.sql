-- CEO is the approver. Published description and features can be saved directly,
-- matching the existing CEO exemption for price, VIN, year, make and model.
CREATE OR REPLACE FUNCTION vehicles_wording_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('raptors.allow_consequential_edit', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF auth_role() IS NOT DISTINCT FROM 'ceo' THEN
    RETURN NEW;
  END IF;
  IF OLD.status IN ('approved', 'available', 'reserved', 'sold')
     AND (NEW.description IS DISTINCT FROM OLD.description OR NEW.features IS DISTINCT FROM OLD.features) THEN
    RAISE EXCEPTION 'published wording changes need a CEO approval request';
  END IF;
  RETURN NEW;
END;
$$;
