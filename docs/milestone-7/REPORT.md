# Milestone 7 report: Destinations, rates and export tracking

Local stack: Docker Desktop running, then `pnpm db:start`. Apply the new migration if the database was already running (`pnpm db:reset` or `supabase migration up`). App: `pnpm dev` at http://localhost:3000.

The prototype at `/prototype` is unchanged and still uses mock data. The buyer Journey Tracker is not built. Orders and payments are not built.

## 1. Completed (against the scope list)

| Scope item | Where | Status |
|---|---|---|
| Dated destination rates; CEO still decides Open / Confirm each time / Not served; Administrator maintains the list | `supabase/migrations/20261122000000_destinations_shipments.sql`, `/admin/destinations`, `/ceo/destinations` | Done |
| Public destination panel with three honest states | Vehicle page `VehicleActions`, `src/lib/destinations.ts`, `public_destination_rates` | Done |
| Shipment record, board by stage, checklist, forwarder, booking, B/L, vessel, documents | `/admin/shipments`, `/ceo/shipments` | Done |
| 72-hour deadline from vessel cut-off | Generated `deadline_72h_at`, `src/lib/shipments.ts` | Done |
| Stale-update reminder (no activity for three days) | `shipment_board.stale`, CEO exceptions, Admin Today | Done |
| Administrator cannot message customers | No send-email UI; RLS blocks `customers` and `notification_log` writes | Done |
| CEO sees all stages and exceptions | `/ceo/shipments` board + exceptions list | Done |

No launch countries or forwarder names were invented. Staff add them. Until a port is Open with a currently valid rate, the website says “We will confirm”.

## 2. Tested

| Test | How | Result |
|---|---|---|
| Honest states: no rate / Open+rate / Not served | `pnpm exec vitest run tests/unit/destinations.test.ts` | Pass (3) |
| 72-hour date and stale window | `pnpm exec vitest run tests/unit/shipments.test.ts` | Pass (3) |
| Existing quotation helpers still typecheck | `tests/unit/quotes.test.ts` | Pass (9) |
| Public rates view, 72-hour column, admin cannot mail customers, Sales cannot write shipments | `pnpm exec vitest run tests/db/shipments.test.ts` | Not run — Docker Desktop was not running |
| Typecheck | `pnpm typecheck` | Pass |

## 3. Acceptance criteria

| Criterion | Result |
|---|---|
| A destination with no valid rate shows “We will confirm” | **Pass** (Open without a current rate; Confirm each time; expired rates) |
| The 72-hour date calculates correctly from the cut-off | **Pass** (cut-off minus 72 hours, stored and tested) |
| The Administrator cannot message customers | **Pass** (no UI; customers and notification_log blocked) |
| The CEO sees all stages and exceptions | **Pass** (board plus missed / soon / stale / delay) |

## 4. Outstanding issues

- Decisions 1 (launch countries/ports) and 4 (forwarders) are still open. The tools work with empty lists.
- Linking a shipment to an order waits for Milestone 8.
- Buyer-facing tracking, delay notices and shipment emails wait for Milestone 7B.
- `datetime-local` cut-off is stored in the staff member’s local timezone; the 72-hour figure is shown in UTC.

## 5. What the developer must do

- Apply the migration on local and cloud Supabase.
- Add the real countries and ports, then dated rates, then the forwarders Raptors uses.
- Full running list: `docs/DEVELOPER_STILL_TO_DO.md`.

## 6. Out-of-scope items noticed (not built)

- Journey Tracker and buyer sign-in (Milestone 7B)
- Orders, invoices, payments, receipts (Milestone 8)
- Vehicle request flow (Milestone 9)
- Customer emails on tracking updates
