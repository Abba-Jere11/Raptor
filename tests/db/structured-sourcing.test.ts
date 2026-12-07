import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { localSql } from "../helpers/local-sql";

describe("structured sourcing migration", () => {
  it("saves details atomically, preserves the message and restricts access", () => {
    const migration = readFileSync(join(process.cwd(), "supabase", "migrations", "20261206000000_structured_sourcing_enquiries.sql"), "utf8");
    const result = localSql(`
      BEGIN;
      CREATE TEMP SEQUENCE sourcing_test_rate_seq START 9000000000000;
      ALTER TABLE public.enquiry_rate ALTER COLUMN id DROP IDENTITY IF EXISTS;
      ALTER TABLE public.enquiry_rate ALTER COLUMN id SET DEFAULT nextval('pg_temp.sourcing_test_rate_seq');
      ${migration}
      DO $test$
      DECLARE
        saved record;
        marker text := gen_random_uuid()::text;
        saved_message text;
        saved_make text;
      BEGIN
        IF has_function_privilege('anon', 'public.submit_sourcing_enquiry(text,text,text,text,uuid,uuid,text,text,text,text,jsonb)', 'execute')
           OR has_function_privilege('authenticated', 'public.submit_sourcing_enquiry(text,text,text,text,uuid,uuid,text,text,text,text,jsonb)', 'execute')
           OR NOT has_function_privilege('service_role', 'public.submit_sourcing_enquiry(text,text,text,text,uuid,uuid,text,text,text,text,jsonb)', 'execute')
           OR has_table_privilege('anon', 'public.enquiry_sourcing_details', 'select')
           OR has_table_privilege('authenticated', 'public.enquiry_sourcing_details', 'update') THEN
          RAISE EXCEPTION 'incorrect sourcing privileges';
        END IF;

        SELECT * INTO STRICT saved FROM submit_sourcing_enquiry(
          'Sourcing Test', marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
          repeat('x', 1200), 'test:' || marker, '/', '{"make":"Mercedes-Benz","model":"G-Class"}'
        );
        SELECT e.message, d.make INTO saved_message, saved_make
        FROM enquiries e JOIN enquiry_sourcing_details d ON d.enquiry_id = e.id
        WHERE e.id = saved.enquiry_id;
        IF saved_message IS DISTINCT FROM repeat('x', 1200) OR saved_make IS DISTINCT FROM 'Mercedes-Benz' THEN
          RAISE EXCEPTION 'sourcing data not saved correctly';
        END IF;

        BEGIN
          PERFORM submit_sourcing_enquiry(
            'Sourcing Test', 'invalid-' || marker || '@example.test', NULL, 'email', NULL, NULL, NULL,
            'hello', 'test:invalid:' || marker, '/', jsonb_build_object('make', repeat('x', 81))
          );
          RAISE EXCEPTION 'oversized preference was accepted';
        EXCEPTION WHEN check_violation THEN
          NULL;
        END;
        IF EXISTS (SELECT 1 FROM customers WHERE email = 'invalid-' || marker || '@example.test') THEN
          RAISE EXCEPTION 'failed submission left a customer behind';
        END IF;
      END;
      $test$;
      ROLLBACK;
    `);
    expect(result).not.toContain("ERROR");
  });
});
