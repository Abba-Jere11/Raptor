-- Read-only inspection queries for the vehicle reference activation script.
-- No production data is changed by this file.

BEGIN READ ONLY;

SELECT column_name, data_type, is_nullable, column_default, is_generated, generation_expression
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'form_reference_values'
ORDER BY ordinal_position;

SELECT constraint_name, constraint_type, check_clause
FROM information_schema.table_constraints AS constraints
LEFT JOIN information_schema.check_constraints AS checks USING (constraint_catalog, constraint_schema, constraint_name)
WHERE constraints.table_schema = 'public' AND constraints.table_name = 'form_reference_values'
ORDER BY constraint_type, constraint_name;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'form_reference_values'
ORDER BY indexname;

SELECT obj_description('public.form_reference_values'::regclass, 'pg_class') AS table_comment;

SELECT t.tgname, pg_get_triggerdef(t.oid, true) AS trigger_definition,
       p.proname AS function_name, pg_get_functiondef(p.oid) AS function_definition
FROM pg_trigger AS t
JOIN pg_proc AS p ON p.oid = t.tgfoid
WHERE t.tgrelid = 'public.form_reference_values'::regclass
  AND NOT t.tgisinternal
ORDER BY t.tgname;

SELECT pg_get_functiondef('public.normalize_form_reference(text)'::regprocedure) AS normalize_function;

SELECT category, status.active, count(reference.id)::int AS count
FROM (VALUES ('fuel'), ('transmission'), ('drivetrain')) AS categories(category)
CROSS JOIN (VALUES (true), (false)) AS status(active)
LEFT JOIN public.form_reference_values AS reference
  ON reference.category = categories.category AND reference.active = status.active
GROUP BY category, status.active
ORDER BY category, status.active DESC;

SELECT id, category, name, public.normalize_form_reference(name) AS normalized_name,
       active, parent_id, aliases, source_key
FROM public.form_reference_values
WHERE category IN ('fuel', 'transmission', 'drivetrain')
ORDER BY category, public.normalize_form_reference(name), name, id;

SELECT category, parent_id, public.normalize_form_reference(name) AS normalized_name,
       count(*)::int AS count, array_agg(name ORDER BY name) AS spellings
FROM public.form_reference_values
WHERE category IN ('fuel', 'transmission', 'drivetrain')
GROUP BY category, parent_id, public.normalize_form_reference(name)
HAVING count(*) > 1
ORDER BY category, normalized_name;

WITH aliases AS (
  SELECT reference.category, reference.id, reference.name, reference.active,
         alias.value AS alias, public.normalize_form_reference(alias.value) AS normalized_alias
  FROM public.form_reference_values AS reference
  CROSS JOIN LATERAL unnest(reference.aliases) AS alias(value)
  WHERE reference.category IN ('fuel', 'transmission', 'drivetrain')
)
SELECT category, normalized_alias, count(*)::int AS count,
       json_agg(json_build_object('id', id, 'name', name, 'alias', alias, 'active', active) ORDER BY name, alias) AS records
FROM aliases
GROUP BY category, normalized_alias
HAVING count(*) > 1
ORDER BY category, normalized_alias;

WITH aliases AS (
  SELECT reference.category, reference.id, reference.name, alias.value AS alias,
         public.normalize_form_reference(alias.value) AS normalized_alias
  FROM public.form_reference_values AS reference
  CROSS JOIN LATERAL unnest(reference.aliases) AS alias(value)
  WHERE reference.category IN ('fuel', 'transmission', 'drivetrain')
)
SELECT aliases.category, aliases.name AS alias_owner, aliases.alias, canonical.name AS canonical_name
FROM aliases
JOIN public.form_reference_values AS canonical
  ON canonical.category = aliases.category
  AND canonical.id <> aliases.id
  AND public.normalize_form_reference(canonical.name) = aliases.normalized_alias
ORDER BY aliases.category, aliases.alias, aliases.name;

WITH desired(category, name) AS (
  VALUES
    ('fuel', 'Petrol'), ('fuel', 'Diesel'), ('fuel', 'Hybrid'),
    ('fuel', 'Plug-in Hybrid (PHEV)'), ('fuel', 'Electric'), ('fuel', 'LPG'), ('fuel', 'CNG'),
    ('transmission', 'Automatic'), ('transmission', 'Manual'), ('transmission', 'CVT'), ('transmission', 'DCT'),
    ('drivetrain', 'FWD'), ('drivetrain', 'RWD'), ('drivetrain', 'AWD'), ('drivetrain', '4WD')
)
SELECT desired.category, desired.name AS canonical_name,
       count(reference.id)::int AS normalized_matches,
       count(reference.id) FILTER (WHERE reference.name = desired.name)::int AS exact_name_matches,
       count(reference.id) FILTER (WHERE reference.active)::int AS active_matches,
       coalesce(json_agg(json_build_object('id', reference.id, 'name', reference.name,
         'active', reference.active, 'parent_id', reference.parent_id, 'aliases', reference.aliases)
         ORDER BY reference.name) FILTER (WHERE reference.id IS NOT NULL), '[]'::json) AS records
FROM desired
LEFT JOIN public.form_reference_values AS reference
  ON reference.category = desired.category
  AND reference.parent_id IS NULL
  AND public.normalize_form_reference(reference.name) = public.normalize_form_reference(desired.name)
GROUP BY desired.category, desired.name
ORDER BY desired.category, desired.name;

SELECT category, count(*) FILTER (WHERE parent_id IS NOT NULL)::int AS rows_with_parent
FROM public.form_reference_values
WHERE category IN ('fuel', 'transmission', 'drivetrain')
GROUP BY category
ORDER BY category;

ROLLBACK;
