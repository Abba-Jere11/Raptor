# Listing management, enquiries, logo, and M8 polish

## Implemented

### Vehicle listings
- New vehicles are created as **Available** (CEO and Administrator).
- **Unlist** uses status `withdrawn` (shown as “Unlisted”); **Relist** returns to Available. Media and enquiry history are kept.
- CEO can create and edit listings (`/ceo/vehicles/new`, editable vehicle detail). Reserved/sold remain payment-driven.
- Migration: `supabase/migrations/20261203000000_listing_vin_enquiry.sql` (guard, VIN optional, enquiry subject).

### Logo
- Official vector PDF stored at `public/brand/source/RAG_logo.pdf`.
- Rasterized via `scripts/render-official-logo.mjs` into `public/brand/lockup-*.png` and emblems.
- `Wordmark` uses the official lockup (no interim crop hacks).

### Homepage and contact
- Dealer platforms band replaced with sourcing CTA.
- Homepage enquiry section (`#enquiry`) for general / sourcing messages.
- Contact always in nav/footer; `/contact` always renders with phone `+1 425-324-4669`, Seattle location, and a subject + message form.

### VIN
- Optional on create/edit; nullable in the database (partial unique when present).
- Removed from public specs and JSON-LD; removed from customer quotation/invoice lines.

### Enquiries and email
- Submissions still persist first via `submit_enquiry`; email runs after and cannot undo the save.
- Staff alerts go to the assigned CEO and other active CEO emails.
- Subject stored on `enquiries` and shown in the CEO inbox.
- Resend env vars documented in `.env.local.example`.

### Milestone 8 polish
- Orders / payments / invoices / receipts workflow unchanged in structure; PDFs now embed the vehicle cover when media exists.
- Email merge fields extended for invoice and receipt templates; optional `vehicle_image_url` in HTML emails.

## Tested
- `pnpm exec vitest run tests/unit/orders.test.ts tests/unit/quotes.test.ts` (after enquiry subject test update).
- Local Docker / linked Supabase migration could **not** be applied in this environment (Docker unavailable; linked project privilege 403). Apply `20261203000000_listing_vin_enquiry.sql` on the target database before relying on create-as-available, optional VIN, or enquiry subject.

## Awaiting external setup
- `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, verified domain (SPF/DKIM/DMARC).
- CEO approval of customer email templates (`enquiry_received`, `quotation_sent`, `invoice_sent`, `payment_received`, `paid_in_full`).
- Bank details in Website content before invoices send.
- Active CEO `staff_users` row with a real email for staff notifications.

## Incomplete / out of scope
- Milestone 7B Journey Tracker and buyer order-confirmation portal.
- Milestone 9 vehicle-request board (sourcing CTA uses the enquiry form).
- Card payment gateways (not planned).
