import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { localSql } from "../helpers/local-sql";

describe("form reference foundation", () => {
  it("enforces relationships, duplicate prevention and staff permissions", () => {
    const migration = (name: string) => readFileSync(join(process.cwd(), "supabase", "migrations", name), "utf8");
    const result = localSql(`
      BEGIN;
      CREATE TEMP SEQUENCE reference_test_audit_seq START 9000000000000;
      ALTER TABLE public.audit_log ALTER COLUMN id DROP IDENTITY IF EXISTS;
      ALTER TABLE public.audit_log ALTER COLUMN id SET DEFAULT nextval('pg_temp.reference_test_audit_seq');
      ${migration("20261206000000_structured_sourcing_enquiries.sql")}
      ${migration("20261206010000_form_reference_foundation.sql")}
      ${migration("20261206030000_destination_reference_validation.sql")}
      ${migration("20261206030000_destination_reference_validation.sql")}
      ${migration("20261206000000_structured_sourcing_enquiries.sql")}
      ${migration("20261206010000_form_reference_foundation.sql")}
      DO $setup$ BEGIN
        PERFORM set_config('test.marker', gen_random_uuid()::text, true);
        PERFORM set_config('request.jwt.claims', jsonb_build_object(
          'sub', (SELECT id FROM staff_users WHERE role = 'ceo' AND status = 'active' LIMIT 1),
          'role', 'authenticated', 'aal', 'aal2'
        )::text, true);
      END $setup$;
      SET LOCAL ROLE authenticated;
      DO $ceo$
      DECLARE
        make_id uuid;
        model_id uuid;
        country_id uuid;
        port_id uuid;
        destination_id uuid;
        marker text := current_setting('test.marker');
      BEGIN
        INSERT INTO form_reference_values (category, name) VALUES ('make', marker) RETURNING id INTO make_id;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('model', 'Model', make_id) RETURNING id INTO model_id;
        INSERT INTO form_reference_values (category, name) VALUES ('country', 'Country ' || marker) RETURNING id INTO country_id;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('port', 'Port ' || marker, country_id) RETURNING id INTO port_id;
        INSERT INTO destinations (country, port) VALUES ('Country ' || marker, 'Port ' || marker) RETURNING id INTO destination_id;
        BEGIN
          INSERT INTO destinations (country, port) VALUES ('Country ' || marker, 'Wrong port');
          RAISE EXCEPTION 'unmatched destination port was accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'unmatched destination port was accepted' THEN RAISE; END IF;
        END;
        UPDATE form_reference_values SET active = false WHERE id = port_id;
        UPDATE form_reference_values SET active = false WHERE id = country_id;
        UPDATE destinations SET country = 'Country ' || marker, port = 'Port ' || marker, notes = 'Unchanged legacy pair' WHERE id = destination_id;
        IF form_reference_usage(make_id) <> 1 THEN RAISE EXCEPTION 'dependent usage missing'; END IF;
        BEGIN
          INSERT INTO form_reference_values (category, name) VALUES ('make', chr(9) || upper(marker) || chr(9));
          RAISE EXCEPTION 'duplicate make accepted';
        EXCEPTION WHEN unique_violation THEN NULL;
        END;
        BEGIN
          UPDATE form_reference_values SET name = marker || 'changed' WHERE id = make_id;
          RAISE EXCEPTION 'used value was renamed';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'used value was renamed' THEN RAISE; END IF;
        END;
        BEGIN
          UPDATE form_reference_values SET active = false WHERE id = make_id;
          RAISE EXCEPTION 'parent with active child was deactivated';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'parent with active child was deactivated' THEN RAISE; END IF;
        END;
        UPDATE form_reference_values SET active = false WHERE id = model_id;
        UPDATE form_reference_values SET active = false WHERE id = make_id;
        BEGIN
          UPDATE form_reference_values SET active = true WHERE id = model_id;
          RAISE EXCEPTION 'child activated under inactive parent';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'child activated under inactive parent' THEN RAISE; END IF;
        END;
        BEGIN
          DELETE FROM form_reference_values WHERE id = model_id;
          RAISE EXCEPTION 'staff could delete reference values';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
      END $ceo$;
      RESET ROLE;
      DO $admin_claims$ BEGIN
        PERFORM set_config('request.jwt.claims', jsonb_build_object(
          'sub', (SELECT id FROM staff_users WHERE role = 'administrator' AND status = 'active' LIMIT 1),
          'role', 'authenticated', 'aal', 'aal2'
        )::text, true);
      END $admin_claims$;
      SET LOCAL ROLE authenticated;
      DO $admin$
      DECLARE country_id uuid;
      BEGIN
        INSERT INTO form_reference_values (category, name) VALUES ('country', current_setting('test.marker')) RETURNING id INTO country_id;
        INSERT INTO form_reference_values (category, name, parent_id) VALUES ('port', 'Port', country_id);
        BEGIN
          INSERT INTO form_reference_values (category, name, parent_id) VALUES ('model', 'Wrong parent', country_id);
          RAISE EXCEPTION 'wrong parent type accepted';
        EXCEPTION WHEN foreign_key_violation THEN NULL;
        END;
      END $admin$;
      RESET ROLE;
      DO $aal1_claims$ BEGIN
        PERFORM set_config('request.jwt.claims', jsonb_build_object(
          'sub', (SELECT id FROM staff_users WHERE role = 'ceo' AND status = 'active' LIMIT 1),
          'role', 'authenticated', 'aal', 'aal1'
        )::text, true);
      END $aal1_claims$;
      SET LOCAL ROLE authenticated;
      DO $aal1$ BEGIN
        BEGIN
          INSERT INTO form_reference_values (category, name) VALUES ('make', 'Forbidden without MFA');
          RAISE EXCEPTION 'reference created without MFA';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
      END $aal1$;
      RESET ROLE;
      DO $sales_claims$ BEGIN
        PERFORM set_config('request.jwt.claims', jsonb_build_object(
          'sub', (SELECT id FROM staff_users WHERE role = 'sales' AND status = 'active' LIMIT 1),
          'role', 'authenticated', 'aal', 'aal2'
        )::text, true);
      END $sales_claims$;
      SET LOCAL ROLE authenticated;
      DO $sales$ BEGIN
        BEGIN
          INSERT INTO form_reference_values (category, name) VALUES ('make', 'Forbidden');
          RAISE EXCEPTION 'sales could add a reference';
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
        BEGIN
          PERFORM form_reference_usage_all();
          RAISE EXCEPTION 'sales could inspect usage';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'sales could inspect usage' THEN RAISE; END IF;
        END;
      END $sales$;
      RESET ROLE;
      SET LOCAL ROLE anon;
      DO $anon$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM form_reference_values WHERE category = 'country' AND name = current_setting('test.marker')) THEN
          RAISE EXCEPTION 'active references unavailable publicly';
        END IF;
        IF EXISTS (SELECT 1 FROM form_reference_values WHERE NOT active) THEN
          RAISE EXCEPTION 'inactive values exposed publicly';
        END IF;
      END $anon$;
      RESET ROLE;
      ROLLBACK;
    `);
    expect(result).not.toContain("ERROR");
  });
});
