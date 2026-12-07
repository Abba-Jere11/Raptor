-- Serialize quotation handover for an enquiry and reuse its current quotation.
CREATE OR REPLACE FUNCTION create_quote(p_enquiry_id uuid, p_destination_id uuid)
RETURNS quotes
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  e enquiries;
  v vehicles;
  q quotes;
BEGIN
  IF can_quote() IS NOT TRUE THEN
    RAISE EXCEPTION 'only the CEO or authorised Sales staff prepare quotations';
  END IF;
  SELECT * INTO e FROM enquiries WHERE id = p_enquiry_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'enquiry not found'; END IF;
  IF e.vehicle_id IS NULL THEN RAISE EXCEPTION 'this enquiry has no vehicle to quote'; END IF;

  SELECT * INTO q FROM quotes WHERE enquiry_id = e.id AND status <> 'superseded'
    ORDER BY created_at DESC, id DESC LIMIT 1;
  IF FOUND THEN RETURN q; END IF;

  SELECT * INTO v FROM vehicles WHERE id = e.vehicle_id;
  IF v.status IS DISTINCT FROM 'available' OR v.is_mock THEN
    RAISE EXCEPTION 'a quotation cannot be prepared for a vehicle that is not available';
  END IF;
  IF p_destination_id IS NOT NULL AND EXISTS (SELECT 1 FROM destinations WHERE id = p_destination_id AND status = 'not_served') THEN
    RAISE EXCEPTION 'Raptors does not currently export to this destination';
  END IF;
  PERFORM set_config('raptors.quote_fn', 'on', true);
  INSERT INTO quotes (enquiry_id, customer_id, vehicle_id, destination_id, valid_until, prepared_by)
  VALUES (e.id, e.customer_id, v.id, coalesce(p_destination_id, e.destination_id), current_date + 14, auth.uid())
  RETURNING * INTO q;
  INSERT INTO quote_lines (quote_id, kind, label, amount_cents, position)
  VALUES (q.id, 'vehicle', v.year || ' ' || v.make || ' ' || v.model || coalesce(' ' || v.trim, ''), v.price_cents, 0);
  PERFORM set_config('raptors.quote_fn', 'off', true);
  RETURN q;
END;
$$;
REVOKE ALL ON FUNCTION create_quote(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_quote(uuid, uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
