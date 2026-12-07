# Still to do

Running list for the developer. Later milestones add to it; items stay until done.

**Where we are.** Milestones 0–8 and the public redesign are in the codebase. Listings create as **Available**; CEO/Admin can **unlist** / **relist**. Official logo is in `public/brand`. Enquiries, quotations, destinations, shipments, orders, invoices, payments and receipts are in the portals. The Journey Tracker and vehicle-request board (M9) are **not** built yet.

Apply migration `20261203000000_listing_vin_enquiry.sql` on every database (local or cloud) before using the new listing/VIN/enquiry behaviour. See `docs/listing-enquiries-m8-polish/REPORT.md`.

Homepage marketing stills (G63 / Porsche / Range Rover) are in `public/stand-in` for hero fallback, story and closing CTA. They are still labelled STAND-IN and are not inventory photos.

---

## Do every time you work locally

- Docker Desktop on → `pnpm db:start` → `pnpm dev` (http://localhost:3000).
- Staff sign-in: `/sign-in`. Test logins: `tests/helpers/fixtures.ts` (password + TOTP).
- Local email: Mailpit http://127.0.0.1:54324 until Resend is configured.
- Unlisted (`withdrawn`) vehicles stay editable so they can be prepared and relisted.

---

## Do next (unblocks real use)

### Content and inventory (no new accounts required)

- [ ] Fill Website content in the CEO / admin portal: legal name, dealer licence, address, phone, year started (Decision 2). Until saved, the public site leaves them off.
- [ ] Fill **bank details for invoices** under CEO → Website content (bank name, account name, account number; routing / SWIFT when known). Invoices will not send until those three are saved. Do not invent account numbers (Decisions 3, 13).
- [ ] Set the default deposit (USD) on the same bank form, or leave blank / 0 for pay in full (Decision 7). The CEO can still change the deposit on each invoice.
- [ ] Save a WhatsApp number starting with `+` so the header / contact button appears (Decision 9).
- [ ] Publish About, Contact, Legal, guides and FAQs when the wording is ready.
- [ ] Add real destination rows (country + port) under Destinations. CEO sets Open / Confirm each time / Not served. Add dated freight rates on each port so the vehicle page can show an estimate instead of “We will confirm”.
- [ ] Add the forwarders Raptors actually uses (Administrator → Shipments → New shipment). Do not invent names.
- [ ] Approve the starter email templates under `/ceo/templates` before relying on customer email, including **invoice_sent**, **payment_received** and **paid_in_full**.
- [ ] Set `quote_discount_limit_cents` in site settings when the CEO agrees a limit (Decision 15).
- [ ] Keep adding real vehicles with real JPEG/PNG/WebP photos (cover chosen in admin). Failed or unwanted shots: delete in the media panel. Optional: one 360° sequence (≥24 frames).
- [ ] Decide what sold / delivery strips may show on the homepage (Decision 17). Current behaviour: year/make/model/location or description/place only — no price or customer name.

### Production accounts and keys

Full notes: `docs/milestone-0/04_accounts_to_create.md`.

- [ ] Password manager (Raptors’ name)
- [ ] Domain access (DNS)
- [ ] GitHub organisation + private repo
- [ ] Vercel team
- [ ] Supabase org, US region, separate **test** and **production** projects → keys in `.env.local` / production (same names as `.env.local.example`)
- [ ] **Resend** + SPF / DKIM / DMARC → `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`
- [ ] Production `RATE_LIMIT_SALT` (long random string; do not rely on the service-role key slice)
- [ ] Sentry (no customer PII or prices)
- [ ] Uptime checks: public site, `/admin`, `/ceo`, tracker (when built)
- [ ] Plausible (public pages only) → then add the script
- [ ] **Mux** only if you need video *upload* (https links work without it) → `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET`, webhook `/api/webhooks/mux`

### First production CEO

- [ ] `pnpm bootstrap:ceo -- ceo@your-domain "Name"` then enrol two-step at `/sign-in`.

---

## Waiting on the client (needed before later milestones)

Placeholders: `docs/PLACEHOLDERS_TO_REPLACE.md`. Decisions: `docs/milestone-0/01_decisions_register.md`.

- [ ] Final high-resolution logo, light and dark (Decision 8). Header/footer still crop the interim file in CSS.
- [ ] Real listing photography for vehicles (marketing stand-ins on the homepage are not a substitute for inventory galleries).
- [ ] Platforms to name beyond Manheim / OpenLane text, and whether logos may be shown (Decision 10).
- [ ] Launch countries and ports (Decision 1 → Milestone 7)
- [ ] Freight forwarders (Decision 4 → Milestone 7)
- [ ] Fee schedule for quotation lines (Decision 5)
- [ ] Bank for USD wires + answers in `docs/milestone-0/03_bank_questions.md` (Decisions 3, 13 → Milestone 8)
- [ ] Invoice / receipt wording with the accountant (Decision 13 → Milestone 8)
- [ ] Customer email and document wording beyond the starter drafts (Decision 14)
- [ ] Deposit rules (Decision 7 → Milestone 8)
- [ ] Buyer ID at full payment or at deposit (Decision 16 → Milestone 7B)
- [ ] Sourcing procedure, customer-facing “found car” experience, request pricing (Decisions 6, 11, 12 → Milestone 9)

---

## Do not build yet

Journey tracker and the vehicle-request flow are Milestones 7B / 9.
