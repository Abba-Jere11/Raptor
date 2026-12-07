import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { localSql } from "../helpers/local-sql";

describe("public enquiry readiness migration", () => {
  it("preserves messages and vehicle context and prepares sourcing quotes atomically", () => {
    const migration = (name: string) => readFileSync(join(process.cwd(), "supabase", "migrations", name), "utf8");
    const result = localSql(`
      BEGIN;
      CREATE TEMP SEQUENCE public_test_audit_seq START 9000000000000;
      CREATE TEMP SEQUENCE public_test_rate_seq START 9000000000000;
      ALTER TABLE public.audit_log ALTER COLUMN id DROP IDENTITY IF EXISTS;
      ALTER TABLE public.audit_log ALTER COLUMN id SET DEFAULT nextval('pg_temp.public_test_audit_seq');
      ALTER TABLE public.enquiry_rate ALTER COLUMN id DROP IDENTITY IF EXISTS;
      ALTER TABLE public.enquiry_rate ALTER COLUMN id SET DEFAULT nextval('pg_temp.public_test_rate_seq');
      ${migration("20261206000000_structured_sourcing_enquiries.sql")}
      ${migration("20261206010000_form_reference_foundation.sql")}
      ${migration("20261206020000_vehicle_reference_validation.sql")}
      DROP TRIGGER enquiry_sourcing_reference_guard ON enquiry_sourcing_details;
      ${migration("20261206040000_public_enquiry_readiness.sql")}
      ${migration("20261206040000_public_enquiry_readiness.sql")}
      ${migration("20261206050000_sourcing_reference_usage.sql")}
      ${migration("20261206050000_sourcing_reference_usage.sql")}
      ${migration("20261206060000_enquiry_quote_deduplication.sql")}
      ${migration("20261206060000_enquiry_quote_deduplication.sql")}
      ${migration("20261206070000_reference_source_metadata.sql")}
      ${migration("20261206080000_sourcing_manual_vehicle_references.sql")}
      ${migration("20261206080000_sourcing_manual_vehicle_references.sql")}
      DO $test$
      DECLARE
        marker text := gen_random_uuid()::text;
        make_id uuid; model_id uuid; country_id uuid; port_id uuid; other_country uuid; other_port uuid;
        vehicle uuid; saved record; sourcing record; contact record; quote_row quotes; repeat_quote quotes;
        original_message text := '  Customer message' || chr(10);
      BEGIN
        PERFORM set_config('request.jwt.claims', jsonb_build_object(
          'sub', (SELECT id FROM staff_users WHERE role = 'ceo' AND status = 'active' LIMIT 1),
          'role', 'authenticated', 'aal', 'aal2'
        )::text, true);
        INSERT INTO form_reference_values (category, name) VALUES ('make', 'Make-' || marker) RETURNING id INTO make_id;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('model', 'Model', make_id) RETURNING id INTO model_id;
        INSERT INTO form_reference_values (category, name) VALUES ('country', 'Country-' || marker) RETURNING id INTO country_id;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('port', 'Port A', country_id) RETURNING id INTO port_id;
        INSERT INTO form_reference_values (category, name) VALUES ('country', 'Other-' || marker) RETURNING id INTO other_country;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('port', 'Port B', other_country) RETURNING id INTO other_port;
        INSERT INTO vehicles (stock_number, year, make, model, trim, price_cents, status)
        VALUES ('RA-7' || txid_current()::text, 2020, 'Make-' || marker, 'Model', 'Original trim', 100, 'available')
        RETURNING id INTO vehicle;
        SELECT * INTO STRICT saved FROM submit_enquiry(
          'information', 'Public Test', marker || '@example.test', NULL, 'email', vehicle, NULL, NULL,
          original_message, 'test:info:' || marker, '/inventory/test', NULL
        );
        UPDATE vehicles SET trim = 'Changed trim' WHERE id = vehicle;
        IF NOT EXISTS (SELECT 1 FROM enquiries WHERE id = saved.enquiry_id AND message = original_message
          AND vehicle_id = vehicle AND vehicle_snapshot = '2020 Make-' || marker || ' Model Original trim') THEN
          RAISE EXCEPTION 'message or vehicle snapshot was not preserved';
        END IF;
        BEGIN
          UPDATE enquiries SET vehicle_snapshot = 'changed' WHERE id = saved.enquiry_id;
          RAISE EXCEPTION 'vehicle snapshot was editable';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'vehicle snapshot was editable' THEN RAISE; END IF;
        END;

        SELECT * INTO STRICT sourcing FROM submit_sourcing_enquiry(
          'Public Test', 'source-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
          original_message, 'test:source:' || marker, '/#enquiry',
          jsonb_build_object('budget_max', '150000.50', 'budget_currency', 'USD',
            'destination_country', 'Country-' || marker, 'destination_port', 'Port A',
            'destination_country_id', country_id::text, 'destination_port_id', port_id::text)
        );
        IF NOT EXISTS (SELECT 1 FROM enquiry_sourcing_details WHERE enquiry_id = sourcing.enquiry_id
          AND budget_max = '150000.50' AND budget_currency = 'USD'
          AND destination_country_id = country_id AND destination_port_id = port_id) THEN
          RAISE EXCEPTION 'structured sourcing data was not saved';
        END IF;
        IF form_reference_usage(port_id) <> 1 OR form_reference_usage(country_id) <> 2 THEN
          RAISE EXCEPTION 'sourcing reference usage not counted';
        END IF;
        PERFORM submit_sourcing_enquiry(
          'Public Test', 'manual-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
          'Details', 'test:manual:' || marker, '/#enquiry',
          jsonb_build_object('make', '  Custom maker  ', 'model', 'Custom model')
        );
        IF NOT EXISTS (SELECT 1 FROM enquiry_sourcing_details WHERE make = '  Custom maker  '
          AND model = 'Custom model' AND make_reference_id IS NULL AND model_reference_id IS NULL) THEN
          RAISE EXCEPTION 'manual vehicle values were not preserved';
        END IF;
        PERFORM submit_sourcing_enquiry(
          'Public Test', 'selected-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
          'Details', 'test:selected:' || marker, '/#enquiry',
          jsonb_build_object('make', 'Make-' || marker, 'model', 'Model',
            'make_reference_id', make_id::text, 'model_reference_id', model_id::text)
        );
        IF NOT EXISTS (SELECT 1 FROM enquiry_sourcing_details WHERE make_reference_id = make_id AND model_reference_id = model_id) THEN
          RAISE EXCEPTION 'selected vehicle reference IDs were not preserved';
        END IF;
        BEGIN
          PERFORM submit_sourcing_enquiry(
            'Public Test', 'mismatch-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
            'Details', 'test:mismatch:' || marker, '/#enquiry',
            jsonb_build_object('make', 'Make-' || marker, 'model', 'Wrong model',
              'make_reference_id', make_id::text, 'model_reference_id', model_id::text)
          );
          RAISE EXCEPTION 'mismatched model was accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'mismatched model was accepted' THEN RAISE; END IF;
        END;
        BEGIN
          UPDATE form_reference_values SET name = 'Changed port' WHERE id = port_id;
          RAISE EXCEPTION 'used sourcing port was renamed';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'used sourcing port was renamed' THEN RAISE; END IF;
        END;
        BEGIN
          PERFORM submit_sourcing_enquiry(
            'Public Test', 'bad-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
            'Details', 'test:bad:' || marker, '/#enquiry',
            jsonb_build_object('destination_country', 'Country-' || marker, 'destination_port', 'Port B',
              'destination_country_id', country_id::text, 'destination_port_id', other_port::text)
          );
          RAISE EXCEPTION 'mismatched destination was accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'mismatched destination was accepted' THEN RAISE; END IF;
        END;
        IF EXISTS (SELECT 1 FROM customers WHERE email = 'bad-' || marker || '@example.test') THEN
          RAISE EXCEPTION 'failed sourcing enquiry was not atomic';
        END IF;

        PERFORM set_config('request.jwt.claims', '{"role":"authenticated","aal":"aal1"}', true);
        BEGIN
          PERFORM create_sourcing_quote(sourcing.enquiry_id, NULL, vehicle);
          RAISE EXCEPTION 'unauthorised sourcing quotation was accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'unauthorised sourcing quotation was accepted' THEN RAISE; END IF;
        END;
        PERFORM set_config('request.jwt.claims', jsonb_build_object(
          'sub', (SELECT id FROM staff_users WHERE role = 'ceo' AND status = 'active' LIMIT 1),
          'role', 'authenticated', 'aal', 'aal2'
        )::text, true);
        SELECT * INTO STRICT contact FROM submit_enquiry(
          'enquiry', 'Public Test', 'contact-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
          'Contact message', 'test:contact:' || marker, '/contact', 'Vehicle sourcing request'
        );
        BEGIN
          PERFORM create_sourcing_quote(contact.enquiry_id, NULL, vehicle);
          RAISE EXCEPTION 'a contact enquiry was treated as sourcing';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'a contact enquiry was treated as sourcing' THEN RAISE; END IF;
        END;
        SELECT * INTO STRICT quote_row FROM create_sourcing_quote(sourcing.enquiry_id, NULL, vehicle);
        IF quote_row.enquiry_id <> sourcing.enquiry_id OR quote_row.vehicle_id <> vehicle OR NOT EXISTS (
          SELECT 1 FROM enquiries WHERE id = sourcing.enquiry_id AND vehicle_id = vehicle AND message = original_message
        ) THEN RAISE EXCEPTION 'sourcing quotation was not linked correctly'; END IF;
        SELECT * INTO STRICT repeat_quote FROM create_quote(sourcing.enquiry_id, NULL);
        IF repeat_quote.id <> quote_row.id OR (SELECT count(*) FROM quotes WHERE enquiry_id = sourcing.enquiry_id) <> 1 THEN
          RAISE EXCEPTION 'repeat handover created a duplicate quotation';
        END IF;
      END $test$;
      ROLLBACK;
    `);
    expect(result).not.toContain("ERROR");
  });
});
