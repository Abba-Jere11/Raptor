# Raptors Auto Group — Country, Port and Vehicle Reference Data Integration

You are working in the existing Raptors Auto Group application. This is a focused reference-data and form-harmonisation task. Do not redesign the website, rebuild forms, change unrelated workflows, or invent a new product architecture.

## Files supplied

1. `raptors_countries_ports_catalogue.csv` — 249 ISO-listed countries/territories and 521 curated known-port rows. Countries without a known seaport in this curated list are still included with a blank port. The port list is a practical starter catalogue, not a claim that every small harbour or every operational/vehicle-capable port worldwide is listed.
2. `raptors_vehicle_make_model_catalogue.csv` — all 6,040 `kind=car` rows from VehiclesDB release 2026.12.0, with make/model slugs, display names, aliases, body types, evidenced countries/regions, lifecycle and year fields.
3. `raptors_vehicle_versions_trims_examples.csv` — common version/badge/trim examples for frequently encountered models. These are examples, not a universal specification; availability changes by model year and market.

VehiclesDB attribution is required under its CC-BY-4.0 release: display **“Vehicle data by VehiclesDB”** with a link to https://vehiclesdb.com in an appropriate catalogue/about/data-source location. Preserve upstream notices if present in the release's ATTRIBUTION.md. Source release: 2026.12.0.

## Phase 1 — inspect before changing anything

- Inspect the existing Supabase schema, migrations, seed scripts, generated database types, RLS policies, server actions/API routes, validation schemas, and every current form that captures a country, port, vehicle make, model, version, badge, trim, year or vehicle description.
- Search the entire repository for these fields and identify every use, including general enquiry, vehicle sourcing enquiry, inventory creation/editing, quotations, admin tools and any internal staff view.
- Report the existing tables/columns and form paths before making schema changes. Reuse existing tables/columns where sensible. Do not create duplicate reference tables or parallel form systems.
- Do not assume the current database schema. Do not overwrite or delete existing user-entered values. Do not break existing records or public form submissions.

## Phase 2 — reconcile the reference data

- Import countries as the canonical country list. Store ISO alpha-2 codes and display names. Include all supplied countries/territories, even where there is no seaport row.
- Import port rows as seaports linked to the country. Keep port names as customer-friendly labels. Keep source/status metadata where useful. Do not imply that a listed port accepts RoRo or vehicle imports unless separately verified.
- Import the 6,040 car model rows, grouped by make. Use stable source slugs/IDs or deterministic IDs. Preserve aliases, former IDs, body types, lifecycle, year ranges, and country/region evidence when the existing schema can accommodate them.
- The dataset reports 320 car make slugs but the CSV contains 321 distinct displayed make labels because `Auto Union` and `Auto-Union` appear separately. Inspect and reconcile this deliberately. Do not silently discard either row; map aliases to a canonical make only when safe, and preserve the source spelling as an alias.
- Deduplicate by stable canonical identity, not merely by display-name case. Keep distinct models that happen to share a display name under different makes.
- Import the versions/trims examples as optional suggested values only. Do not present them as exhaustive or universally valid. They vary by year and country. Do not create a false universal make/model/trim combination.
- Model-year and generation must be selectable/recordable even if not pre-seeded. A year can be entered manually when missing.

## Phase 3 — preserve manual entry everywhere

Every relevant dropdown/autocomplete must include a final **Others** option (or equivalent “Enter manually” action), including:
- Country
- Port
- Vehicle make
- Vehicle model
- Model year / generation
- Version / badge / series
- Trim / package

Selecting Others must reveal a text field and must not block submission. Preserve both the selected reference ID (if any) and the exact manual text. Do not replace manual text with a guessed catalogue match. Do not force a user to choose a listed port or vehicle when their required value is absent.

For countries/ports: if a country has no known port in the list, the user must still be able to choose the country and select Others to type the port/location name. Do not remove landlocked countries from the country list; they simply have no seaport options by default.

For vehicles: allow a make to be entered manually, then allow model/version/trim to be entered manually even if the make is not in the catalogue. Do not make version, badge or trim mandatory if the existing form does not require them.

## Phase 4 — forms and staff visibility

- Harmonise the existing forms in place. Do not redesign their layout or remove existing fields, validation, enquiry categories, attachments, notifications or submission behaviour.
- Add the country → port dependency only where a port is relevant. Changing country must clear an incompatible previously selected port. Searchable dropdowns should be case-insensitive and support aliases.
- Add vehicle selection hierarchically: make → model → year/generation → version/badge → trim. Keep later levels optional and permit manual entry at every level.
- For a general enquiry, keep the vehicle and port fields optional. The user may simply ask a general question and submit without selecting either.
- Persist the submitted selected IDs and manual values with the enquiry/sourcing request/inventory record as appropriate. Preserve the exact original text so staff can understand what the customer entered.
- Raptors staff must see the submitted country, port, make, model, year, version/badge and trim in enquiry details and relevant internal views. Clearly distinguish catalogue selections from manually entered values where useful.
- Keep existing enquiry routing, email notifications, attachments, CEO notifications and staff workflows working.

## Phase 5 — CEO/admin management

- Preserve the existing CEO access model. The CEO must retain access to all countries, ports, makes, models, years/generations, versions/badges and trims across the entire catalogue, regardless of country or subsidiary/department filters.
- Do not create a country-specific or port-specific restriction for the CEO.
- Where the application already has admin reference-data management, integrate additions there. Do not invent an unnecessary new admin module.
- CEO/admin must be able to add, edit, deactivate/reactivate and merge duplicate reference entries safely. Do not hard-delete an item already used by enquiries or inventory; archive/deactivate it and retain historical labels.
- Add a safe way for authorised staff to review manual “Others” values and promote a verified value into the shared catalogue. Promotion must not rewrite historical enquiry text.
- Keep audit fields (created_by, created_at, updated_by, updated_at) if consistent with the existing project conventions.

## Phase 6 — SQL and migration requirements

- Create proper versioned Supabase/PostgreSQL migration(s) and an idempotent seed/import script. Do not ask the user to manually paste thousands of rows into SQL Editor.
- Use bulk inserts/upserts or COPY-compatible staging for the CSVs. Avoid one enormous handwritten SQL statement.
- Preserve existing primary keys and foreign-key relationships. Add nullable reference IDs and manual-text columns only where necessary after inspecting the real schema.
- Add appropriate unique constraints and indexes for country code, country+port identity, make slug, make+model slug, aliases/search fields and foreign keys.
- Use transactions where appropriate. Seed scripts must be safe to rerun without duplicates.
- Update RLS policies and server-side authorization consistently with the current security model. Public enquiry forms may read active reference data and submit enquiries, but must not gain permission to edit the shared catalogue. Only authorised CEO/admin roles may manage shared reference data.
- Do not expose privileged Supabase service-role credentials to the browser.
- Update generated TypeScript database types and validation schemas after migrations.
- Include rollback/recovery notes and explain any migration that cannot safely be automated.

## Phase 7 — quality checks

- Verify all 249 supplied countries/territories exist in the country reference table.
- Verify 521 supplied port rows are imported, including Nigeria's Apapa, Tin Can Island, Lekki Deep Sea Port, Onne, Calabar and Warri.
- Verify all 6,040 car model rows are accounted for after documented canonicalisation. Explain the 320-slug/321-display-name Auto Union discrepancy in the report.
- Verify common makes/models and their aliases are searchable.
- Test each Others/manual-entry path, including country with no listed port, unknown make, unknown model, unknown badge and unknown trim.
- Test general enquiry submission with no vehicle and no port selected.
- Test enquiry details and staff view to ensure all chosen and manually entered values are visible.
- Test CEO access across the full catalogue and verify non-admin users cannot mutate reference data.
- Run the project's lint, typecheck, tests and production build. Fix regressions introduced by this task.

## Required final report

At completion, provide:
1. Files inspected and forms affected.
2. Tables/columns reused or created and why.
3. Migration and seed file paths, exact commands run, and whether they completed.
4. Counts imported for countries, ports, makes and models; explain any deduplication.
5. RLS/role changes and confirmation that CEO-wide access remains intact.
6. Tests/build results.
7. Any manual action the project owner must still take, stated clearly.

Do not stop after planning. Complete the implementation, migrations, data import scripts, form integration, tests and report. Do not ask for approval for ordinary terminal commands. If a production database credential or external permission is genuinely unavailable, do not invent it or expose secrets; complete all safe local work and clearly identify the one blocker.
