ALTER TABLE public.quote_lines
  ADD COLUMN quantity integer NOT NULL DEFAULT 1,
  ADD COLUMN unit_price_cents bigint NOT NULL DEFAULT 0,
  ADD COLUMN discount_percent_basis_points integer;

-- Bypass quote_children_guard for this one-time vehicle-line backfill.
DO $$
DECLARE
  prior_quote_fn text := current_setting('raptors.quote_fn', true);
BEGIN
  PERFORM set_config('raptors.quote_fn', 'on', true);
  UPDATE public.quote_lines
  SET unit_price_cents = amount_cents;
  PERFORM set_config('raptors.quote_fn', coalesce(prior_quote_fn, 'off'), true);
END;
$$;

ALTER TABLE public.quote_lines
  ADD CONSTRAINT quote_lines_quantity_range CHECK (quantity BETWEEN 1 AND 10000),
  ADD CONSTRAINT quote_lines_unit_price_range CHECK (
    unit_price_cents >= 0
    AND unit_price_cents::numeric * quantity <= 9007199254740991
  ),
  ADD CONSTRAINT quote_lines_discount_percent_range CHECK (
    discount_percent_basis_points IS NULL
    OR (kind = 'discount' AND discount_percent_basis_points BETWEEN 1 AND 10000)
  ),
  ADD CONSTRAINT quote_lines_discount_quantity CHECK (kind <> 'discount' OR quantity = 1);

CREATE OR REPLACE FUNCTION quote_line_calculate_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  qid uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.quote_id ELSE NEW.quote_id END;
  subtotal bigint;
  other_discount bigint;
BEGIN
  PERFORM 1 FROM quotes WHERE id = qid FOR UPDATE;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF NEW.kind = 'vehicle' THEN
    NEW.quantity := 1;
    IF TG_OP = 'UPDATE'
       AND NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
       AND NEW.unit_price_cents IS NOT DISTINCT FROM OLD.unit_price_cents THEN
      NEW.unit_price_cents := NEW.amount_cents;
    ELSIF TG_OP = 'INSERT' AND NEW.unit_price_cents = 0 AND NEW.amount_cents > 0 THEN
      NEW.unit_price_cents := NEW.amount_cents;
    END IF;
    NEW.amount_cents := NEW.unit_price_cents;
  ELSIF NEW.kind = 'discount' THEN
    NEW.quantity := 1;
    SELECT coalesce(sum(quantity::bigint * unit_price_cents), 0)::bigint
      INTO subtotal
      FROM quote_lines
      WHERE quote_id = NEW.quote_id
        AND kind <> 'discount'
        AND id IS DISTINCT FROM CASE WHEN TG_OP = 'UPDATE' THEN OLD.id ELSE NULL END;
    IF NEW.discount_percent_basis_points IS NOT NULL THEN
      NEW.unit_price_cents := 0;
      NEW.amount_cents := round(
        subtotal::numeric * NEW.discount_percent_basis_points / 10000
      )::bigint;
    ELSE
      IF TG_OP = 'INSERT' AND NEW.unit_price_cents = 0 AND NEW.amount_cents > 0 THEN
        NEW.unit_price_cents := NEW.amount_cents;
      END IF;
      NEW.amount_cents := NEW.unit_price_cents;
    END IF;

    SELECT coalesce(sum(amount_cents), 0)::bigint
      INTO other_discount
      FROM quote_lines
      WHERE quote_id = NEW.quote_id
        AND kind = 'discount'
        AND id IS DISTINCT FROM NEW.id;
    IF other_discount + NEW.amount_cents > coalesce(subtotal, 0) THEN
      RAISE EXCEPTION 'Discounts cannot exceed the quotation subtotal.';
    END IF;
  ELSE
    IF TG_OP = 'INSERT' AND NEW.unit_price_cents = 0 AND NEW.amount_cents > 0 THEN
      NEW.unit_price_cents := NEW.amount_cents;
    END IF;
    NEW.amount_cents := NEW.quantity::bigint * NEW.unit_price_cents;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER quote_lines_calculate_before_write
  BEFORE INSERT OR UPDATE OR DELETE ON public.quote_lines
  FOR EACH ROW EXECUTE FUNCTION quote_line_calculate_before_write();

CREATE OR REPLACE FUNCTION quote_line_recalculate_percent_discounts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  qid uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.quote_id ELSE NEW.quote_id END;
  subtotal bigint;
  fixed_discount bigint;
  percent_discount numeric;
  prior_quote_fn text := current_setting('raptors.quote_fn', true);
BEGIN
  IF TG_OP = 'DELETE' AND OLD.kind = 'discount' THEN
    RETURN OLD;
  ELSIF TG_OP = 'INSERT' AND NEW.kind = 'discount' THEN
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' AND NEW.kind = 'discount' AND OLD.kind = 'discount' THEN
    RETURN NEW;
  END IF;

  SELECT coalesce(sum(quantity::bigint * unit_price_cents), 0)::bigint
    INTO subtotal
    FROM quote_lines
    WHERE quote_id = qid AND kind <> 'discount';

  SELECT
    coalesce(sum(amount_cents) FILTER (WHERE discount_percent_basis_points IS NULL), 0)::bigint,
    coalesce(sum(round(subtotal::numeric * discount_percent_basis_points / 10000)), 0)
    INTO fixed_discount, percent_discount
    FROM quote_lines
    WHERE quote_id = qid AND kind = 'discount';

  IF fixed_discount + percent_discount > subtotal THEN
    RAISE EXCEPTION 'Discounts cannot exceed the quotation subtotal.';
  END IF;

  PERFORM set_config('raptors.quote_fn', 'on', true);
  UPDATE quote_lines
    SET amount_cents = round(subtotal::numeric * discount_percent_basis_points / 10000)::bigint
    WHERE quote_id = qid
      AND kind = 'discount'
      AND discount_percent_basis_points IS NOT NULL
      AND amount_cents IS DISTINCT FROM round(subtotal::numeric * discount_percent_basis_points / 10000)::bigint;
  PERFORM set_config('raptors.quote_fn', coalesce(prior_quote_fn, 'off'), true);

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER quote_lines_recalculate_percent_discounts
  AFTER INSERT OR UPDATE OR DELETE ON public.quote_lines
  FOR EACH ROW EXECUTE FUNCTION quote_line_recalculate_percent_discounts();

CREATE OR REPLACE FUNCTION new_quote_version(p_id uuid)
RETURNS quotes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old quotes;
  q quotes;
BEGIN
  IF NOT can_quote() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  SELECT * INTO old FROM quotes WHERE id = p_id;
  IF NOT FOUND OR old.status NOT IN ('sent', 'declined', 'expired') THEN
    RAISE EXCEPTION 'a new version starts from a sent, declined or expired quotation';
  END IF;
  PERFORM set_config('raptors.quote_fn', 'on', true);
  INSERT INTO quotes (
    enquiry_id, customer_id, vehicle_id, destination_id, shipping_method, valid_until, not_included,
    customer_note, supersedes_id, prepared_by
  )
  VALUES (
    old.enquiry_id, old.customer_id, old.vehicle_id, old.destination_id, old.shipping_method, current_date + 14,
    old.not_included, old.customer_note, old.id, auth.uid()
  )
  RETURNING * INTO q;
  INSERT INTO quote_lines (
    quote_id, kind, label, amount_cents, position, quantity, unit_price_cents, discount_percent_basis_points
  )
    SELECT q.id, kind, label, amount_cents, position, quantity, unit_price_cents, discount_percent_basis_points
    FROM quote_lines
    WHERE quote_id = old.id
    ORDER BY (kind = 'vehicle') DESC, position, id;
  INSERT INTO quote_local_charges (quote_id, label, estimate_cents, note, position)
    SELECT q.id, label, estimate_cents, note, position FROM quote_local_charges WHERE quote_id = old.id;
  PERFORM set_config('raptors.quote_fn', 'off', true);
  RETURN q;
END;
$$;
