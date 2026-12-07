# Form standardisation project register

Updated: 2026-12-06. This is a working register, not approval of any milestone.
The user confirmed that the Supabase project linked to this repository is production.

## Decisions and boundaries

- Remove the prototype vehicle-request submission feature without deleting request records or database objects.
- Homepage sourcing remains an enquiry; structured sourcing belongs to M4/M5.
- Reference-data management is restricted to CEO and Administrator, enforced server-side and in the database.
- The later reference-data requirements supersede the M2 decision to require
  approved makes and models: manual values must be supported throughout.
- Preserve existing layouts, workflow distinctions, permissions, financial records and issued documents.
- Continue remaining milestones in order and provide one consolidated report.
- The current public forms submit to `enquiries`. The CEO category views use
  the enquiry kind, source, subject and linked vehicle; Contact is shown with
  general enquiries. A sourcing enquiry remains in sourcing if a vehicle is
  later linked for a quotation.
- Legacy `contact_messages` and `vehicle_requests` records are not included in
  these views. They must be inventoried and reconciled with existing customers,
  references, statuses and communications before a reviewed migration; no
  legacy records have been changed by the category-view update.

## Milestones

| Milestone | Scope | Status |
|---|---|---|
| M1 | Technical readiness, migration reconciliation and prototype removal | Prototype removed; deployed migration state unverified |
| M2 | Shared reference data and validation foundation | Implemented; destination validation migration awaits application |
| M3 | Vehicle forms, media and inventory inputs | Implemented; browser interaction checks remain |
| M4 | Public forms and enquiries | Implemented; migration application and deployed verification pending |
| M5 | CEO enquiry management and communications | Partially implemented; end-to-end communication and handover checks pending |
| M6 | Quotations and documents | Partially implemented; full lifecycle regression pending |
| M7 | Orders, invoices and payments | Partially implemented; full lifecycle regression pending |
| M8 | Destinations, rates and shipments | Partially implemented; shipping-method context and workflow checks pending |
| M9 | Company settings and website management | Partially implemented; role and publishing workflow checks pending |
| M10 | Staff, approvals, audit and templates | Existing workflows inventoried; acceptance checks pending |
| M11 | Authentication and security inputs | Partially implemented; authentication workflow checks pending |
| M12 | Supporting actions, regression and rollout | In progress; deployed migration state and end-to-end regression pending |

## Inventory and completion register

The prior audit counted 83 logical interfaces, including 72 independent entry workflows:
61 non-prototype and 11 prototype workflows. Create/edit operations count separately;
conditional sections and steps do not. Filters, local favourites and checklists are
interfaces but are not independent business forms. Repeated rows on one screen are
counted once. This is a working audit count, not proof of deployed completeness.

Status **Inspected** means code-level audit only, not that an interaction passed tests.
All rows remain unapproved. The field-level requiredness, backend/RPC, permissions,
dependencies and test evidence must be verified and expanded in the owning milestone;
the concise field descriptions below are not exhaustive validation specifications.
An asterisk marks a filter/control rather than an independent entry workflow.

| ID | Interface; route | Principal fields and destination | Status / milestone |
|---|---|---|---|
| P1 | Homepage enquiry and conditional sourcing; `/` | Contact, subject, optional vehicle, message and sourcing preferences; customers/enquiries/events | Implemented; M4 migration pending |
| P2 | Contact enquiry; `/contact` | Contact preference, subject, message; customers/enquiries/events | Implemented; M4 migration pending |
| P3 | Vehicle information drawer; `/inventory/[slug]` | Contact, message, vehicle; enquiries | Implemented; M4 migration pending |
| P4 | Vehicle quotation-request drawer; `/inventory/[slug]` | Contact, destination, message, vehicle; enquiries | Implemented; M4 migration pending |
| P5* | Inventory filters; `/inventory` | Search, make/model, specifications, ranges, status, sort; URL | Inspected; M3 |
| P6* | Shipping selector; `/inventory/[slug]` | Country/port and published rate; client state | Existing published-rate behaviour retained; M4 |
| P7* | Saved vehicle; inventory/vehicle | Vehicle selection; device storage | Existing local behaviour retained; M4 |
| V1 | Create listing; `/admin/vehicles/new`, `/ceo/vehicles/new` | VIN, year, make/model, specifications, title, price, description, features; vehicles | Inspected; M3 |
| V2 | Edit listing; vehicle detail | V1 fields and change reason; vehicles/approvals | Inspected; M3 |
| V3 | Unlist; vehicle detail | Reason; vehicle status | Inspected; M3 |
| V4 | Cost; admin vehicle detail | Kind, amount, note; vehicle_costs | Inspected; M3 |
| V5 | Photo upload; vehicle detail | Files; vehicle_media/storage | Inspected; M3 |
| V6 | 360 upload; vehicle detail | Frames; vehicle_media/storage | Inspected; M3 |
| V7 | Document upload; vehicle detail | File, kind, visibility; vehicle_media/storage | Inspected; M3 |
| V8 | Video link; vehicle detail | URL; vehicle_media | Inspected; M3 |
| V9 | Video upload; vehicle detail | File; vehicle_media/provider | Inspected; M3 |
| V10 | Photo flaw; vehicle detail | Label; vehicle_media | Inspected; M3 |
| V11 | Replace failed media; `/admin/media` | File; vehicle_media/storage | Inspected; M3 |
| V12* | Admin vehicle search/filter; `/admin/vehicles` | Query/status; URL | Inspected; M3 |
| E1* | Enquiry list filters; `/ceo/enquiries` | Query, status, owner, kind, date; URL | Inspected; M5 |
| E2 | Enquiry status/owner; `/ceo/enquiries/[id]` | Status, staff; enquiries/events | Inspected; M5 |
| E3 | Internal note; enquiry detail | Note; enquiry_events | Inspected; M5 |
| E4 | Customer reply; enquiry detail | Recipient, subject, message, idempotency key; customer_communications | Inspected; M5 |
| E5 | Prepare quotation; enquiry detail | Optional destination; create_quote RPC | Inspected; M5 |
| Q1 | Quote header; `/ceo/quotes/[id]` | Destination, shipping, validity, exclusions, note; quotes | Inspected; M6 |
| Q2 | Add line; quote detail | Kind, label, amount, position; quote_lines | Inspected; M6 |
| Q3 | Edit line; quote detail | Kind, label, amount; quote_lines | Inspected; M6 |
| Q4 | Add local charge; quote detail | Label, optional estimate, note; quote_local_charges | Inspected; M6 |
| Q5 | Edit local charge; quote detail | Label, optional estimate, note; quote_local_charges | Inspected; M6 |
| Q6 | Accept quote; quote detail | Method, date, note; quotes/orders | Inspected; M6 |
| Q7 | Decline quote; quote detail | Reason; quotes | Inspected; M6 |
| O1 | Invoice preparation; `/ceo/orders/[id]` | Deposit, due date, note; invoices | Inspected; M7 |
| O2 | Record payment; order detail | Amount, date, kind, bank reference, cleared; payments/receipts | Inspected; M7 |
| O3 | Override; order detail | Step, reason; order_overrides | Inspected; M7 |
| O4 | Approval request; order detail | Type, amount/payment or step, summary; approval_requests | Inspected; M7 |
| O5 | Cancel order; order detail | Reason; orders | Inspected; M7 |
| O6 | Order status; order detail | Status; orders | Inspected; M7 |
| O7 | Customer update; order detail | Message; communications/notifications | Inspected; M7 |
| D1 | Add destination; admin/CEO destinations | Country, port, notes, status; destinations | Inspected; M8 |
| D2 | Inline destination edit; destination lists | Country, port, notes, status; destinations | Inspected; M8 |
| D3 | Destination detail edit; destination detail | Country, port, status, methods, transit, notes; destinations | Inspected; M8 |
| D4 | Add rate; destination detail | Method, estimates, dates, transit range, notes; destination_rates | Inspected; M8 |
| S1 | Create shipment; `/admin/shipments/new` | Vehicle, optional destination/order; shipments | Inspected; M8 |
| S2 | Add forwarder; shipment workflow | Name, notes; forwarders | Inspected; M8 |
| S3 | Shipment detail; admin/CEO shipment detail | Stage, destination, forwarder, method, identifiers, loading port, consignee, dates, delay, notes; shipments | Inspected; M8 |
| S4* | Checklist; shipment detail | Completion; shipment_checklist_items | Inspected; M8 |
| S5 | Operational update; shipment detail | Stage, place, time, note, delay, arrival; shipment_updates | Inspected; M8 |
| S6 | Shipment document; shipment detail | Label, kind, file; shipment_documents/storage | Inspected; M8 |
| W1 | Company settings; admin/CEO website | Legal name, licence, city, year, WhatsApp, addresses; site_settings | Inspected; M9 |
| W2 | Payment settings; `/ceo/website` | Private bank/payment fields and default deposit; site_settings | Inspected; M9 |
| W3 | Page editor; admin/CEO website | Title, body, SEO, publish; site_pages | Inspected; M9 |
| W4 | Create guide; `/admin/website` | Slug, title, topic, date, minutes, body, SEO; guides | Inspected; M9 |
| W5 | Edit guide; admin/CEO website | Guide fields and publish; guides | Inspected; M9 |
| W6 | Create FAQ; `/admin/website` | Question, answer, order; faqs | Inspected; M9 |
| W7 | Edit FAQ; admin/CEO website | Question, answer, order, publish; faqs | Inspected; M9 |
| W8 | Create platform; website | Name; dealer_platforms | Inspected; M9 |
| W9 | Edit platform; `/ceo/website` | Name, publish; dealer_platforms | Inspected; M9 |
| W10 | Featured proposal; `/admin/website` | Vehicle; featured proposal/approval | Inspected; M9 |
| W11 | Delivery proposal; `/admin/website` | Description, place; delivery proposal/approval | Inspected; M9 |
| A1 | Staff authorisation; `/ceo/staff` | Email, role, notes; staff_authorisations | Inspected; M10 |
| A2 | Create staff; `/admin/staff` | Authorisation, name; staff/auth | Inspected; M10 |
| A3 | Approval decision; `/ceo/approvals` | Decline reason; approval_requests/RPC | Inspected; M10 |
| A4* | Audit filter; `/ceo/audit` | Table; URL | Inspected; M10 |
| A5 | Template editor; `/ceo/templates/[key]` | Subject, eyebrow, heading, body, button label; email_templates | Inspected; M10 |
| H1 | Sign-in; `/sign-in` | Email, password; auth provider | Inspected; M11 |
| H2 | Reset request; sign-in workflow | Email; auth provider | Inspected; M11 |
| H3 | Password change; `/sign-in/reset` | Password, confirmation; auth provider | Inspected; M11 |
| H4 | Two-step; `/sign-in/two-step` | Code, factor context; auth provider | Inspected; M11 |
| T1 | Prototype request; `/prototype/site/request-a-vehicle` | Four-step request; vehicle_requests | Removed and targeted route/link checks passed; not approved |
| T2* | Prototype inventory filters; `/prototype/site/inventory` | Mock filters; client state | Inspected; classification pending |
| T3* | Prototype destination estimator; prototype vehicle | Mock country/port; client state | Inspected; shared mock dependency; classification pending |
| T4 | Prototype saved-list email; prototype site | Email; simulated submission | Inspected; classification pending |
| T5* | Prototype vehicle search; `/prototype/admin/vehicles` | Search/selection; mock state | Inspected; classification pending |
| T6 | Prototype vehicle edit; prototype admin vehicles | Vehicle fields and media order; mock state | Inspected; classification pending |
| T7 | Prototype staff; `/prototype/admin/staff` | Authorisation, name, email, role; simulated | Inspected; classification pending |
| T8 | Prototype tracking update; `/prototype/admin/shipments/[id]` | Stage, place, date, note, delay; simulated | Inspected; classification pending |
| T9 | Prototype approval; `/prototype/ceo/approvals` | Reason; simulated | Inspected; classification pending |
| T10 | Prototype enquiry; `/prototype/ceo/enquiries` | Status, owner, reply; mock state | Inspected; classification pending |
| T11 | Prototype sourcing board; `/prototype/ceo/requests` | Quote lines; mock state | Inspected; shared mock dependency; classification pending |
| T12 | Prototype quote; `/prototype/ceo/quotes/new` | Customer, vehicle, destination, date, amounts; mock state | Inspected; classification pending |
| T13 | Prototype payment; `/prototype/ceo/payments/[id]` | Amount, date, kind, reference; simulated | Inspected; classification pending |
| T14 | Prototype tracking sign-in; `/prototype/track` | VIN, buyer ID; simulated | Inspected; classification pending |
| T15* | Design-system examples; `/prototype/design-system` | Example controls; no business submission | Inspected; classification pending |

### Source and action index

- Public: `src/components/enquiry/EnquiryForm.tsx`, `src/lib/enquiries.ts`,
  `src/lib/enquiry-actions.ts`, `src/components/inventory/InventoryControls.tsx`.
- Vehicles/media: `src/app/admin/vehicles/VehicleForm.tsx`,
  `src/app/admin/actions.ts`, `src/components/media/VehicleMediaPanel.tsx`,
  `src/app/admin/media/actions.ts`.
- Enquiries/quotes/orders: `src/app/ceo/enquiries/EnquiryControls.tsx`,
  `ReplyForm.tsx`, and `actions.ts`; `src/app/ceo/quotes/[id]/QuoteEditor.tsx`
  and `src/app/ceo/quotes/actions.ts`; `src/app/ceo/orders/[id]/OrderForms.tsx`
  and `src/app/ceo/orders/actions.ts`.
- Destinations/shipments: `src/components/portal/DestinationForms.tsx`,
  `DestinationRateForms.tsx`, `ShipmentForms.tsx`,
  `src/lib/destination-actions.ts` and `src/lib/shipment-actions.ts`.
- Website/staff/auth: `src/components/website/ContentForms.tsx`,
  `src/lib/content-actions.ts`, staff form files and `src/app/auth/actions.ts`.
- Prototypes: `src/prototype/`, `src/app/prototype/`; request persistence remains
  in `src/lib/vehicle-request-actions.ts` and the public-submission migration.

Role guards and full field rules are defined in the relevant files and database
policies; the table above must not be used as an authorization specification.
Important boundaries include administrator-only cost entry, CEO-only payment
settings and approvals, CEO/finance payment recording, and state-specific locks.

## Classification catalogue

| Class | Candidates / invariant |
|---|---|
| Controlled reference | Approved makes, models dependent on make, body, fuel, transmission, drivetrain, condition, countries, ports, context-specific methods and document types; datasets require approval. |
| Validated manual | Names, emails, phone/WhatsApp, VIN, identifiers, URLs, addresses, USD amounts, years, mileage and dates. |
| Descriptive manual | Trim, engine/power, colours, features, messages, notes, reasons, instructions, consignee and authored content. |
| System-generated/calculated | IDs, references, timestamps, totals, document versions and audit metadata. Preserve USD integer-cent accounting. |
| Context-specific status | Vehicle, enquiry, quotation, order, shipment, destination, payment and approval states remain separate. |
| Deliberately different | Condition/title, customer/sourcing country, loading/discharge port, payment kind/method/status, platform/make and forwarder/supplier. |

## Migration register

Local status below means the version was **recorded** in `supabase_migrations` on
the inspected local database, not that the schema was proven identical to the file.
All production/deployment statuses, affected production counts and rollback histories
are **unknown**. No migration was applied during M1. Before any future migration,
record exact affected objects/counts, backfill, compatibility, rollback and verification.
Historical migrations must not be replayed or rolled back on assumption.

| File | Purpose / principal objects | Git | Local | Production |
|---|---|---|---|---|
| `20261102000000_foundation.sql` | Staff, vehicles, costs, approvals, audit/RLS | Tracked | Recorded | Unknown |
| `20261109000000_media.sql` | Vehicle media, storage policies/RPCs | Tracked | Recorded | Unknown |
| `20261109130000_public_inventory.sql` | Public inventory views and slugs | Tracked | Recorded | Unknown |
| `20261109140000_content_approval_types.sql` | Content approval enum values | Tracked | Recorded | Unknown |
| `20261109140100_public_content.sql` | Settings, pages, guides, FAQs, proposals and policies | Tracked | Recorded | Unknown |
| `20261109140200_content_guard.sql` | Content publishing guard | Tracked | Recorded | Unknown |
| `20261110120000_quote_approval_type.sql` | Quote discount approval type | Tracked | Recorded | Unknown |
| `20261110120100_enquiries_quotations.sql` | Customers, enquiries, quotations, templates and RPCs | Tracked | Recorded | Unknown |
| `20261110120200_submit_enquiry_grants.sql` | Enquiry RPC grants | Tracked | Recorded | Unknown |
| `20261110120300_quote_problems_jsonb.sql` | Quote validation RPC return format | Tracked | Recorded | Unknown |
| `20261110120400_quote_problems_setof.sql` | Quote validation RPC return format | Tracked | Recorded | Unknown |
| `20261110120500_quote_blocking_reasons.sql` | Quote validation RPC rename | Tracked | Recorded | Unknown |
| `20261110120600_quote_problems_array_append.sql` | Quote validation array fix | Tracked | Recorded | Unknown |
| `20261122000000_destinations_shipments.sql` | Rates, forwarders, shipments, documents and policies | Tracked | Recorded | Unknown |
| `20261123000000_order_approval_types.sql` | Order approval enum values | Tracked | Recorded | Unknown |
| `20261123000001_orders_payments.sql` | Orders, invoices, payments, receipts and gates | Tracked | Recorded | Unknown |
| `20261203000000_listing_vin_enquiry.sql` | Vehicle VIN/status and enquiry subject/RPC | Untracked | Recorded | Unknown |
| `20261204000000_public_submission_workflows.sql` | vehicle_requests, contact_messages, RPCs/RLS | Untracked | Recorded | Unknown |
| `20261204100000_fix_public_enquiry_rpc.sql` | Enquiry subject and RPC fix | Untracked | Recorded | Unknown |
| `20261205000000_customer_communications.sql` | Customer communication history | Untracked | Recorded | Unknown |
| `20261205010000_company_payment_details.sql` | Private company/payment settings | Untracked | Recorded | Unknown |
| `20261205020000_order_status_update.sql` | Order progress communication | Untracked | Recorded | Unknown |

Dependencies include enum values preceding their consumers, successive quotation
validation RPC revisions, the initial enquiry RPC preceding its fixes, and order
communication following the order schema. Exact deployed definitions, policies,
storage objects and migration checksums require authorized comparison.

## M1 implementation and evidence

- Removed the prototype request page and four-step component, its exclusive make
  list, route catalogue entry and navigation references. Remaining prototype
  sourcing calls to action link to the existing homepage enquiry.
- Kept `vehicle_requests`, its RPC, policies, backend action, records and CEO
  inbox consumer; retirement requires a separate reviewed decision. Mock
  destinations and other mock request data remain used by other prototypes.
- Local read-only count: zero `vehicle_requests` rows. This says nothing about
  hosted or production records. No database rows were changed.
- The hosted URL matches the repository's linked Supabase project reference.
  The user confirmed that linked project is production. DNS resolves; HTTPS
  metadata attempts did not complete. The user reports that a read-only
  PostgreSQL connection is configured, but its variable or file location was
  not visible in the process environment or the inspected `.env.local` keys.
  Deployed migration and schema comparison requires access to that connection
  or a sanitized schema/aggregate export.
- Local metadata: 42 public base tables, 13 views, 90 foreign keys, 455 check
  constraints, 116 indexes, 90 functions, 86 non-internal triggers, 80 public
  policies, eight storage object policies and 42 RLS-enabled public tables.
  These aggregate counts do not prove schema equivalence.
- Next.js route types were regenerated without a build, and the one identified
  obsolete generated page type for the deleted route was removed. The full
  project TypeScript check now passes. No tracked configuration was modified.
- Rollback: restore removed route/component and links from a reviewed backup or
  version-control patch. The removed component had pre-existing uncommitted
  changes; their recovery patch is stored in this session's `files` directory as
  `prototype-request-uncommitted.patch` and was checked against the Git index.
  The committed version alone is not a complete rollback. No database rollback
  is required for this code-only removal.
- Read-only local Playwright regression passed: the removed route returned 404;
  prototype links were checked at desktop, tablet and mobile widths, and the
  homepage enquiry anchor was present. No enquiry was submitted.
- Enquiry parser unit tests: 3 passed. Targeted ESLint: passed. Full
  `tsc --noEmit`: passed after route type regeneration. No production build was
  run. Full E2E, email delivery, hosted and production behavior remain unverified.

## Remaining M1 considerations

The user directed development from the repository migrations without a production
connection. Deployed migration and schema state remain unverified and must be
reviewed in Supabase before applying new SQL. The six later pre-existing
untracked migrations are part of the workspace history but are not proof of
deployed state. Retained prototype backend retirement and other prototype
classifications require separate review; existing records must be preserved.

## M2 foundation and evidence

- A shared reference catalogue supports makes/models, countries/ports, vehicle
  specification categories and shipping methods. Database constraints enforce
  parent relationships and case/whitespace duplicate prevention. Existing
  vehicle and destination text and IDs are unchanged.
- Unambiguous existing vehicle and destination values are imported inactive for
  CEO/Administrator review. Case/whitespace variants with different spellings
  are skipped rather than merged. Current condition and shipping choices are
  seeded from the existing interface; unsupported shipping values are not
  converted. Similar spelling still needs manual review.
- CEO and Administrator can search, add, safely rename, activate and deactivate
  reference values in their existing portals. Server authorization, MFA and
  database policies enforce access; deletion is not granted. The displayed
  usage count covers dependent values and normalized matches in vehicles,
  destinations, rates, shipments and structured sourcing preferences after the
  M5 usage migration. It returns aggregate counts without disclosing customer,
  enquiry or financial data to the Administrator; historical free-text uses
  require separate review.
- Shared email and date-format validation retain existing rules and messages;
  existing USD parsing and form controls remain in use. The dependent option
  helper filters inactive values and returns models/ports only for the chosen
  active parent. The quotation enquiry now filters destination ports by country
  using the existing destinations; it keeps the existing free-text fallback.
- Structured homepage sourcing is stored separately from the customer message
  through the existing enquiry workflow. Older sourcing messages remain intact
  and are not automatically parsed. CEO enquiry details and search include new
  structured requirements.
- Vehicle creation/editing and homepage sourcing now use active make/model and
  specification choices. Unchanged legacy vehicle values remain editable.
  Sourcing values and the original message remain separate; the submitted
  selections are validated by the database.
- Destination management uses active countries and their dependent ports.
  Existing unchanged country/port text and destination IDs are preserved, so
  rates, enquiries and other consumers continue to use existing destinations.
  The new validation migration enforces active pairs on inserts and changes;
  unchanged legacy pairs remain editable.
- Migrations, in order: `20261206000000_structured_sourcing_enquiries.sql`,
  `20261206010000_form_reference_foundation.sql`, and
  `20261206020000_vehicle_reference_validation.sql`, followed by
  `20261206030000_destination_reference_validation.sql`. The user confirmed
  applying the vehicle validation migration. The deployed schema and earlier
  migration versions have not been independently confirmed. The first requires
  the existing text-signature `submit_enquiry` migration. Review and apply the
  destination validation migration before deploying the dependent code.
  Review and activate imported values before creating vehicles or destinations;
  validation rejects new or changed values outside the active catalogue,
  including writes from older deployed clients.
- Other operational forms still use their legacy sources. Quotation, rate and
  shipment shipping rules remain context-specific; later workflow milestones
  must integrate the appropriate values without conflating customer countries,
  sourcing countries, loading ports and discharge ports. These forms are not
  claimed to be standardised or linked to reference IDs.
- Validation: 32 targeted tests passed, including database migration and role
  checks inside rolled-back local transactions; targeted ESLint and TypeScript
  passed. PDF tests logged `fetch failed` while still passing, so external image
  rendering is not verified. The latest reference integration checks passed
  12 targeted tests and TypeScript. Destination integration passed seven
  focused tests, targeted lint and TypeScript; database tests ran in rolled-back
  transactions. Full lint still reports one existing error in the unused
  contact component and 17 warnings. The user deferred the build. Browser
  submission and editing checks for the new selectors remain unverified.

## M3 vehicle inputs and evidence

- Vehicle create/edit forms share approved make/model and specification choices,
  retaining unchanged legacy values. VIN remains optional; trim, engine, power,
  colours, descriptions and features remain manually entered. Title status stays
  separate from vehicle condition.
- Server and form validation now enforce the existing database year, mileage,
  VIN and title rules. Vehicle prices and cost amounts use USD integer cents
  without silently rounding extra decimal places; blank mileage and price require
  explicit input. Photo flaw labels remain free text and reject overlong input.
- Inventory filter choices come from published vehicle records, including legacy
  values, and are read across database pages. This does not change inventory
  listing pagination or convert historical values.
- No new migration is required for M3. The previously supplied destination
  validation migration still awaits confirmation of application.
- Focused vehicle/action, inventory and reference checks passed, including a
  rolled-back database validation test and mocked action submission. Targeted
  lint and TypeScript passed; lint reported eight existing warnings in the
  actions file. Browser create/edit, media upload and end-to-end submissions
  were not tested. No production build was run.

## M4 public enquiry implementation and evidence

- Homepage general and sourcing enquiries, contact enquiries, vehicle information
  requests and vehicle quotation requests remain distinct. Sourcing stays an
  enquiry and stores preferences separately from the original message. Approved
  destination countries and ports are dependent, with manual alternatives.
- New vehicle enquiries capture the listing title and stock number at submission;
  no historical snapshot is invented. The CEO can review sourcing requirements,
  select an available vehicle and prepare a quotation using the existing lifecycle.
- Existing published destination rates and their legacy method labels remain
  visible; the shipping selector creates neither a quotation nor a shipment.
  Favourites remain local. The removed prototype route is not restored.
- Review and apply `20261206040000_public_enquiry_readiness.sql` after the
  structured sourcing, reference foundation and vehicle validation migrations.
  Application of `20261206030000_destination_reference_validation.sql` is not
  confirmed; review and apply it in order if not already applied. The production
  schema was not inspected and must be checked before applying. Populate missing
  approved countries and ports through reference management as needed.
- Local tests cover all five action classifications with mocked persistence and
  notifications, and exercise the SQL migration, role denial and quotation
  creation inside a rolled-back transaction. Browser checks covered conditional
  sourcing fields, manual destination entry, distinct vehicle drawers, missing
  destination and contact validation, and retention of inputs after errors. No
  successful browser submission, actual email delivery, or deployed workflow
  was tested. The user deferred the production build.

## M5-M12 work and outstanding verification

- Enquiry management searches beyond the previous 200-record cap, distinguishes
  enquiry types, surfaces lookup errors and preserves vehicle snapshots in search.
  Reply retries use an idempotency key and successful sends reset the composer.
  `20261206060000_enquiry_quote_deduplication.sql` serializes quote creation by
  enquiry and returns its current non-superseded quotation rather than creating
  a duplicate; normal quotation versioning remains available. Historical
  duplicates are not removed.
- Money parsing rejects unsafe integer cents; date validation checks real calendar
  dates. Newly generated receipt PDFs identify deposit/balance as payment category;
  previously issued PDFs are not replaced. Delayed shipments require a manual
  reason and invalid shipment timestamps are rejected. Company settings, guide
  metadata and password-reset email have additional input checks.
- `20261206050000_sourcing_reference_usage.sql` adds structured sourcing to
  aggregate reference usage and protects used values from renaming. Apply it
  after `20261206040000_public_enquiry_readiness.sql`, then apply
  `20261206060000_enquiry_quote_deduplication.sql`. Confirm that all earlier
  migrations, especially `20261206030000_destination_reference_validation.sql`,
  are already present before applying the pending files. No production migration
  has been run by this work.
- One hundred unit tests and four rollback-only local migration tests passed.
  PDF tests logged `fetch failed`; remote image rendering remains unverified.
  TypeScript passed. Full lint still reports the pre-existing unused contact
  component error and 17 warnings. An isolated production build of the final
  application source passed with example local-only environment settings.
- Successful public submissions, email delivery, full quotation/order/payment and
  shipment journeys, staff permissions and responsive end-to-end regression have
  not been verified. Tests which mutate shared services or send emails were not
  run. Shipping methods remain context-specific: rate options are fixed while
  shipment methods are free text, and the shared catalogue does not identify
  which methods are approved in each context. Do not treat all methods as
  interchangeable without an explicit business rule.

## Supplied reference-data bundle

- Current status: the production Supabase catalogue now contains 249 active
  source countries/territories, 416 active source ports, 320 active source
  makes and 6,040 active source models. Nigeria has six active ports. The
  four-list seed was applied in 33 transactions through the SQL editor; it
  was split because the editor rejected the combined query as too large.
  The earlier version of the seed was run twice without duplicates in an
  isolated minimal PostgreSQL schema; the revised seed and reconciliation
  behavior also passed focused isolated tests. A full production rerun has
  not been performed.
- The database changes in `20261206070000` through `20261206110000` were
  applied through the SQL editor, but are not recorded in the remote migration
  history. Earlier unrecorded migrations were not blindly applied; their
  existing production definitions require separate reconciliation. Do not
  blindly run all pending migrations.
- Local application changes connect homepage sourcing, vehicle creation and
  editing, and destination creation and editing to the reference lists with
  manual alternatives. Model lookup is server-side and paginated. Manual
  homepage values were checked in browser form data without submitting to
  production; authenticated create/edit workflows and production persistence
  have not been verified.
- The public site at `https://raptorsag.com/` is still serving an older
  homepage without the local sourcing form; the updated application code has
  not been confirmed deployed. A deployment of the reviewed application
  changes and actual browser verification are needed before the user can use
  those controls on the live site.
- The vehicle quote-request form now also offers searchable catalogue
  countries and dependent ports, while retaining configured shipping
  destinations and their estimates. Catalogue-only and manual ports are
  retained as destination text rather than treated as configured shipping
  destinations. A local browser check against production reference data
  confirmed Nigeria's six ports, clearing the port on a country change, and
  manual port form data; it did not submit an enquiry. The homepage browser
  check found Mercedes-Benz and G-Class through database-backed search and
  confirmed manual make, model, country and port form data without submitting.
- The quote-form and related unit tests passed (18 tests); targeted lint and
  TypeScript checks passed. The updated quotation end-to-end test has not
  been run against the production-linked environment. A fresh isolated
  production build was stopped after remaining in compilation for over ten
  minutes, so the final quote-form changes do not yet have a completed build.
- After the final seed change, 19 focused unit tests and TypeScript passed.
  The revised seed and isolated manual-vehicle database tests also passed.
  The earlier full unit suite passed 112 tests; repository-wide lint had one
  pre-existing contact-form error and 17 warnings.   An isolated production build passed after the model-search integration and
  before the latest seed-only changes. Full database/browser regression
  remains unverified.
- The entries below document earlier checkpoints and are superseded where
  they differ from this current status.

- The supplied country CSV has 521 data rows: 416 named port rows and 105
  country rows with an empty port. It therefore cannot meet a requirement to
  import 521 named ports without additional source data. The six specified
  Nigerian ports are present. Port listings are not evidence of vehicle or
  RoRo suitability.
- The vehicle CSV contains 6,040 model rows and 320 make slugs. The
  `auto-union` slug uses both `Auto Union` and `Auto-Union` as source labels;
  both spellings must be retained when reconciling source identities.
- The About page contains the requested VehiclesDB credit.
- `20261206070000_reference_source_metadata.sql` adds stable source keys,
  aliases and metadata to the existing reference catalogue and stores the
  optional version examples separately. `scripts\generate-reference-seed.mjs`
  validates the supplied source counts and produces transactional import SQL
  without connecting to a database. The source rows and both Auto Union names
  were imported twice into an isolated PostgreSQL test schema without duplicates;
  no production import was performed. Existing inactive values remain inactive;
  differing existing spellings stop the import for review.
- `20261206080000_sourcing_manual_vehicle_references.sql` permits manual makes
  and models in homepage sourcing and records selected reference IDs. The form
  preserves manual text and its existing manual country/port alternatives. The
  migration must be applied before deploying the matching application code.
- The model and make selectors and reference manager search source aliases.
  Destination creation and editing now include manual country and port controls;
  `20261206090000_manual_destinations.sql` adds the corresponding flags and
  validation guard. These changes have not been verified through an authenticated
  browser workflow or against the full application schema. Destination reference
  IDs are not yet recorded. Inventory creation/editing now have manual make and
  model controls, with text, manual flags and optional catalogue IDs carried
  through the CEO approval payload by
  `20261206100000_manual_vehicle_references.sql`. This migration is not
  deployed. Authorised reference-management forms now allow aliases to be edited;
  alias validation and action authorization have unit tests. Hierarchical
  year/version/trim suggestions, manual-value promotion and safe merge
  management remain incomplete. The imported examples are stored but are not
  yet exposed as suggestions. Full integration and large-catalogue management
  performance remain unverified; do not deploy or import the generated seed yet.
- The generated SQL deliverable is
  `supabase\seed\reference-catalogue-import.sql`; it prepares 249 countries,
  416 named ports, 320 makes, 6,040 models and 30 example rows. The exact
  generated file was imported twice into a separate network-isolated PostgreSQL
  container; both runs retained those counts and the Auto Union alias. This
  used a minimal schema and does not establish safety against production data.
- The new destination guard was tested in the same isolated minimal schema
  with manual values, mismatched country/port pairs and an unchanged legacy
  destination. This is not a full-schema or authenticated workflow test.
- Inventory manual-reference actions and CEO approval were tested against
  isolated PostgreSQL with a minimal schema, not the full application schema.
  The local browser currently points to the linked production project; the
  observed sourcing make and country dropdowns did not show catalogue entries.
  A read-only count against the linked application database returned zero active
  countries, ports, makes and models. Total reference counts were zero
  countries, zero ports, five makes and ten models, all inactive.
  Selecting the source-metadata columns returned HTTP 400, so the existing
  database does not currently expose the schema needed by the supplied seed.
  CLI authentication was subsequently corrected: linked migration history
  agrees through `20261123000001`, but later local migrations are not recorded
  remotely even though some of their objects already exist. The production
  backup list showed no available physical backups and PITR was disabled. A
  private logical role export did not complete and produced an empty SQL file;
  it is not a usable backup. A complete recovery and restore test therefore
  remain prerequisites. No production migration or import was performed.
- Eighteen local migrations from `20261203000000` through `20261206110000`
  are not recorded remotely; the latest was added after the migration-history
  check. Several production objects already exist outside that history, so
  dependencies and existing definitions require reconciliation. In
  particular, `20261205010000_company_payment_details.sql` overwrites existing
  company/payment settings and must not be blindly applied. This is not a
  validated deployment sequence.
- On the subsequent requested production import attempt, the linked CLI
  returned HTTP 403 for both schema queries and migration history. Its project
  list did not contain the linked project. A separately configured read-only
  connection also returned PostgreSQL `42501` when reading the reference
  table. No production SQL was applied in that attempt; access to the linked
  project is required before the schema can be reconciled and imported. A
  local browser check showed that all four manual values reach the homepage
  sourcing form data, without submitting an enquiry. Focused catalogue,
  destination, vehicle and isolated PostgreSQL tests passed (20 tests);
  TypeScript and targeted lint also passed.
- A paginated, alias-aware model lookup is being integrated using
  `20261206110000_reference_model_search.sql` and the reference-models API.
  Initial form page loads no longer transfer the entire model catalogue.
  This work has not yet been verified through an authenticated browser or
  against the complete application database. The matching migration must be
  reconciled and applied before deploying this application change.
- Verification so far: 103 unit tests passed; the final changed enquiry,
  seed and reference unit tests passed again after subsequent edits. TypeScript
  and targeted lint passed after the destination changes. Repository-wide lint
  still has the pre-existing
  inactive contact-component error and 17 warnings. The isolated SQL tests used
  a minimal test schema, not a production schema or full integration environment.
  PDF tests logged image fetch failures. Full database/E2E regression remains
  unrun because the existing suite mutates shared services. After the latest
  model-search edits, all 112 unit tests passed, TypeScript passed, targeted
  lint passed, and a production build passed in an isolated workspace using
  local-only example environment settings. Repository-wide lint still reports
  the pre-existing contact-component error and 17 warnings. An initial isolated
  vehicle database run timed out during container setup; a subsequent retry
  passed, including the SQL search's alias, parent, active-status and page
  checks. This uses a minimal schema, not the full application database.
  Browser tests and full regression remain outstanding.
