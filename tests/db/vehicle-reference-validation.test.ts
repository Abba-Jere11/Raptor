import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { localSql } from "../helpers/local-sql";

describe("vehicle reference validation migration", () => {
  it("enforces approved dependent values while retaining unchanged legacy records", () => {
    const migration = (name: string) => readFileSync(join(process.cwd(), "supabase", "migrations", name), "utf8");
    const result = localSql(`
      BEGIN;
      CREATE TEMP SEQUENCE reference_test_audit_seq START 9000000000000;
      CREATE TEMP SEQUENCE reference_test_rate_seq START 9000000000000;
      ALTER TABLE public.audit_log ALTER COLUMN id DROP IDENTITY IF EXISTS;
      ALTER TABLE public.audit_log ALTER COLUMN id SET DEFAULT nextval('pg_temp.reference_test_audit_seq');
      ALTER TABLE public.enquiry_rate ALTER COLUMN id DROP IDENTITY IF EXISTS;
      ALTER TABLE public.enquiry_rate ALTER COLUMN id SET DEFAULT nextval('pg_temp.reference_test_rate_seq');
      ${migration("20261206000000_structured_sourcing_enquiries.sql")}
      ${migration("20261206010000_form_reference_foundation.sql")}
      ${migration("20261206020000_vehicle_reference_validation.sql")}
      DO $test$
      DECLARE
        marker text := gen_random_uuid()::text;
        make_a uuid;
        model_a uuid;
        make_b uuid;
        model_b uuid;
        vehicle_id uuid;
        saved record;
        long_body text := 'B-' || marker || repeat('B', 82);
      BEGIN
        PERFORM set_config('request.jwt.claims', jsonb_build_object(
          'sub', (SELECT id FROM staff_users WHERE role = 'ceo' AND status = 'active' LIMIT 1),
          'role', 'authenticated', 'aal', 'aal2'
        )::text, true);
        INSERT INTO form_reference_values (category, name) VALUES ('make', 'A-' || marker) RETURNING id INTO make_a;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('model', 'Model A', make_a) RETURNING id INTO model_a;
        INSERT INTO form_reference_values (category, name) VALUES ('make', 'B-' || marker) RETURNING id INTO make_b;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('model', 'Model B', make_b) RETURNING id INTO model_b;
        INSERT INTO form_reference_values (category, name) VALUES ('body', 'Body-' || marker);

        INSERT INTO vehicles (stock_number, year, make, model, body, price_cents, status)
        VALUES ('RA-9' || txid_current()::text, 2020, 'A-' || marker, 'Model A', 'Body-' || marker, 100, 'draft')
        RETURNING id INTO vehicle_id;
        BEGIN
          INSERT INTO vehicles (stock_number, year, make, model, price_cents, status)
          VALUES ('RA-8' || txid_current()::text, 2020, 'A-' || marker, 'Model B', 100, 'draft');
          RAISE EXCEPTION 'a model from another make was accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'a model from another make was accepted' THEN RAISE; END IF;
        END;

        SELECT * INTO STRICT saved FROM submit_sourcing_enquiry(
          'Sourcing Test', marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
          'Please contact me', 'test:' || marker, '/',
          jsonb_build_object('make', 'A-' || marker, 'model', 'Model A', 'body_style', 'Body-' || marker)
        );
        IF NOT EXISTS (SELECT 1 FROM enquiry_sourcing_details WHERE enquiry_id = saved.enquiry_id AND model = 'Model A') THEN
          RAISE EXCEPTION 'approved sourcing values were not saved';
        END IF;
        INSERT INTO form_reference_values (category, name) VALUES ('body', long_body);
        SELECT * INTO STRICT saved FROM submit_sourcing_enquiry(
          'Sourcing Test', 'long-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
          'Please contact me', 'test:long:' || marker, '/',
          jsonb_build_object('body_style', long_body)
        );
        IF NOT EXISTS (SELECT 1 FROM enquiry_sourcing_details WHERE enquiry_id = saved.enquiry_id AND body_style = long_body) THEN
          RAISE EXCEPTION 'long approved reference was not preserved';
        END IF;
        BEGIN
          PERFORM submit_sourcing_enquiry(
            'Sourcing Test', 'bad-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
            'Please contact me', 'test:bad:' || marker, '/',
            jsonb_build_object('make', 'A-' || marker, 'model', 'Model B')
          );
          RAISE EXCEPTION 'unmatched sourcing model was accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'unmatched sourcing model was accepted' THEN RAISE; END IF;
        END;
        IF EXISTS (SELECT 1 FROM customers WHERE email = 'bad-' || marker || '@example.test') THEN
          RAISE EXCEPTION 'failed sourcing submission was not atomic';
        END IF;

        UPDATE form_reference_values SET active = false WHERE id = model_a;
        UPDATE form_reference_values SET active = false WHERE id = make_a;
        UPDATE vehicles SET make = 'A-' || marker, model = 'Model A', notes = 'Legacy value retained' WHERE id = vehicle_id;
        IF NOT EXISTS (SELECT 1 FROM vehicles WHERE id = vehicle_id AND model = 'Model A' AND notes = 'Legacy value retained') THEN
          RAISE EXCEPTION 'unchanged legacy values were lost';
        END IF;
      END $test$;
      ROLLBACK;
    `);
    expect(result).not.toContain("ERROR");
  });
});
