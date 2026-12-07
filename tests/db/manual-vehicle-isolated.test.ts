import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, it } from "vitest";

const container = `raptor-vehicle-reference-${randomUUID()}`;
let started = false;
function docker(args: string[], input?: string) {
  return execFileSync("docker", args, { encoding: "utf8", input });
}
function sql(input: string) {
  return docker(["exec", "-i", container, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"], input);
}

describe("manual vehicle references in isolated PostgreSQL", () => {
  beforeAll(async () => {
    docker(["run", "-d", "--name", container, "--network", "none", "-e", "POSTGRES_PASSWORD=isolated-test-only", "postgres:17"]);
    started = true;
    for (let attempt = 0; attempt < 60; attempt++) {
      if (spawnSync("docker", ["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" }).status === 0) return;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error("Isolated PostgreSQL did not start");
  }, 180_000);

  afterAll(() => {
    if (started) docker(["rm", "-f", container]);
  }, 60_000);

  it("preserves manual values and applies identity changes only through CEO approval", () => {
    sql(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
      CREATE FUNCTION public.is_aal2() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION public.auth_role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.role', true) $$;
      CREATE TABLE public.form_reference_values (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL, name text NOT NULL,
        parent_id uuid REFERENCES public.form_reference_values(id), active boolean NOT NULL DEFAULT true,
        aliases text[] NOT NULL DEFAULT '{}'
      );
      CREATE TABLE public.vehicles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), make text NOT NULL, model text NOT NULL,
        status text NOT NULL DEFAULT 'draft', body text, fuel text, transmission text, drivetrain text,
        price_cents bigint, vin text, year integer, description text, features text[]
      );
      CREATE TABLE public.approval_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), type text, status text, vehicle_id uuid,
        payload jsonb, decided_by uuid, decided_at timestamptz
      );
      INSERT INTO public.vehicles(make, model) VALUES ('Historic Make', 'Historic Model');
    `);
    sql(readFileSync("supabase\\migrations\\20261206100000_manual_vehicle_references.sql", "utf8"));
    sql(`
      DO $test$
      DECLARE make_id uuid; model_id uuid; vehicle_id uuid; approval_id uuid;
      BEGIN
        PERFORM set_config('test.role', 'administrator', true);
        INSERT INTO form_reference_values(category,name) VALUES ('make','Known Make') RETURNING id INTO make_id;
        INSERT INTO form_reference_values(category,name,parent_id) VALUES ('model','Known Model',make_id) RETURNING id INTO model_id;
        INSERT INTO vehicles(make,model,make_manual,model_manual,status)
          VALUES ('Manual Make','Manual Model',true,true,'available') RETURNING id INTO vehicle_id;
        IF NOT EXISTS (SELECT 1 FROM vehicles WHERE id=vehicle_id AND make='Manual Make' AND model='Manual Model') THEN
          RAISE EXCEPTION 'manual identity was not preserved';
        END IF;
        BEGIN
          UPDATE vehicles SET make_manual=false WHERE id=vehicle_id;
          RAISE EXCEPTION 'direct metadata change accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'direct metadata change accepted' THEN RAISE; END IF;
        END;
        BEGIN
          INSERT INTO vehicles(make,model,make_manual,model_manual) VALUES ('Manual Make','Known Model',true,false);
          RAISE EXCEPTION 'manual make accepted a catalogue model';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'manual make accepted a catalogue model' THEN RAISE; END IF;
        END;
        INSERT INTO vehicles(make,model,make_reference_id,model_manual)
          VALUES ('Known Make','Unlisted Model',make_id,true);
        BEGIN
          INSERT INTO vehicles(make,model,make_reference_id,model_reference_id)
            VALUES ('Known Make','Wrong Model',make_id,model_id);
          RAISE EXCEPTION 'mismatched model accepted';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'mismatched model accepted' THEN RAISE; END IF;
        END;
        INSERT INTO approval_requests(type,status,vehicle_id,payload)
          VALUES ('vehicle_change','pending',vehicle_id,jsonb_build_object(
            'make','Known Make','model','Known Model','make_manual',false,'model_manual',false,
            'make_reference_id',make_id,'model_reference_id',model_id)) RETURNING id INTO approval_id;
        BEGIN
          PERFORM approve_vehicle_change(approval_id);
          RAISE EXCEPTION 'administrator approved change';
        EXCEPTION WHEN raise_exception THEN
          IF SQLERRM = 'administrator approved change' THEN RAISE; END IF;
        END;
        PERFORM set_config('test.role', 'ceo', true);
        PERFORM approve_vehicle_change(approval_id);
        IF NOT EXISTS (SELECT 1 FROM vehicles WHERE id=vehicle_id AND make='Known Make' AND model='Known Model'
          AND make_reference_id=make_id AND model_reference_id=model_id AND NOT make_manual AND NOT model_manual) THEN
          RAISE EXCEPTION 'approved identity metadata was not applied';
        END IF;
        UPDATE vehicles SET make=make, model=model WHERE make='Historic Make';
        IF NOT EXISTS (SELECT 1 FROM vehicles WHERE make='Historic Make' AND model='Historic Model') THEN
          RAISE EXCEPTION 'historic record changed';
        END IF;
      END $test$;
    `);
    sql(readFileSync("supabase\\migrations\\20261206110000_reference_model_search.sql", "utf8"));
    sql(`
      DO $test$
      DECLARE make_id uuid; other_make_id uuid; found integer;
      BEGIN
        SELECT id INTO make_id FROM form_reference_values WHERE name='Known Make';
        INSERT INTO form_reference_values(category,name) VALUES ('make','Another Make') RETURNING id INTO other_make_id;
        INSERT INTO form_reference_values(category,name,parent_id,aliases)
          VALUES ('model','Searchable Model',make_id,ARRAY['Special Alias']),
                 ('model','Other Parent Model',other_make_id,ARRAY['Special Alias']);
        INSERT INTO form_reference_values(category,name,parent_id,aliases,active)
          VALUES ('model','Inactive Model',make_id,ARRAY['Special Alias'],false);
        INSERT INTO form_reference_values(category,name,parent_id)
          SELECT 'model', 'Page Model ' || n, make_id FROM generate_series(1,65) n;
        SELECT count(*) INTO found FROM search_active_vehicle_models(make_id,'sPeCiAl aLiAs',0);
        IF found <> 1 THEN RAISE EXCEPTION 'alias, parent or active filtering failed'; END IF;
        SELECT count(*) INTO found FROM search_active_vehicle_models(make_id,'Page Model',0);
        IF found <> 51 THEN RAISE EXCEPTION 'first page limit failed'; END IF;
        SELECT count(*) INTO found FROM search_active_vehicle_models(make_id,'Page Model',50);
        IF found <> 15 THEN RAISE EXCEPTION 'second page failed'; END IF;
      END $test$;
      SET ROLE anon;
      SELECT count(*) FROM search_active_vehicle_models(
        '00000000-0000-0000-0000-000000000000', '', 0
      );
      RESET ROLE;
    `);
    sql(`
      CREATE FUNCTION public.normalize_form_reference(value text) RETURNS text
        LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT lower(btrim(value)) $$;
    `);
    sql(readFileSync("supabase\\migrations\\20261206070000_reference_source_metadata.sql", "utf8"));
    sql(`
      DO $test$
      DECLARE make_id uuid; model_id uuid;
        source jsonb := '[
          {"category":"make","source_key":"test:make","name":"Existing Make","aliases":[],"metadata":{}},
          {"category":"model","source_key":"test:model","parent_source_key":"test:make","name":"Existing Model","aliases":[],"metadata":{}}
        ]'::jsonb;
      BEGIN
        INSERT INTO form_reference_values(category,name,active)
          VALUES ('make','Existing Make',false) RETURNING id INTO make_id;
        INSERT INTO form_reference_values(category,name,parent_id,active)
          VALUES ('model','Existing Model',make_id,false) RETURNING id INTO model_id;
        PERFORM import_reference_catalogue(source);
        IF NOT EXISTS (SELECT 1 FROM form_reference_values WHERE id=make_id AND active AND source_key='test:make')
          OR NOT EXISTS (SELECT 1 FROM form_reference_values WHERE id=model_id AND active AND source_key='test:model') THEN
          RAISE EXCEPTION 'existing catalogue identities were not activated and preserved';
        END IF;
        UPDATE form_reference_values SET active=false WHERE id IN (make_id,model_id);
        PERFORM import_reference_catalogue(source);
        IF EXISTS (SELECT 1 FROM form_reference_values WHERE id IN (make_id,model_id) AND active) THEN
          RAISE EXCEPTION 'rerun changed an intentionally deactivated reference';
        END IF;
        IF (SELECT count(*) FROM form_reference_values WHERE source_key IN ('test:make','test:model')) <> 2 THEN
          RAISE EXCEPTION 'rerun duplicated reference identities';
        END IF;
      END $test$;
    `);
  }, 120_000);
});
