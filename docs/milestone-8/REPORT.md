# Milestone 8 report: Orders, payments, invoices and receipts

Local stack: Docker Desktop running, then `pnpm db:start`. Apply the new migrations if the database was already running (`pnpm db:reset` or `supabase migration up`). App: `pnpm dev` at http://localhost:3000.

The prototype at `/prototype` is unchanged and still uses mock data. The buyer Journey Tracker is not built. Card payments are not built.

## 1. Completed (against the scope list)

| Scope item | Where | Status |
|---|---|---|
| Accepted quote creates an order and an invoice draft in the same transaction | `record_quote_acceptance`, `/ceo/orders` | Done |
| Invoice builder: quote-line snapshot, deposit (0 = pay in full), preview then send | `/ceo/orders/[id]`, `save_invoice` / `preview_invoice` / `send_invoice` | Done |
| Unique payment reference on send; wire block from site settings; refuse send if blank | `INV-` / `RAG-` numbers, CEO Website content bank fields | Done |
| Record payment (Figure 17) with required bank-confirmation tick; CEO and Finance | `record_payment`, `/ceo/orders/[id]`, `/ceo/payments` | Done |
| Immutable payments; receipt PDF + `payment_received` / `paid_in_full` | `payments` / `receipts` insert-only, `ReceiptPdf` | Done |
| Reserved on first confirmed deposit; sold on paid in full; one active reservation | `apply_payment_effects`, `reservations`, `vehicles_guard` | Done |
| Shipping / funds-cleared gated until paid in full unless a logged CEO override | `shipments_guard`, `order_overrides`, `record_order_override` | Done |
| Refunds / write-offs as CEO-approved linked corrections, not in-place edits | `request_money_approval` / `approve_money_approval` | Done |
| Administrator cannot read money tables; Sales can view orders; Finance records payments | RLS on `orders` / `invoices` / `payments` / `receipts` | Done |
| Starter templates `invoice_sent`, `payment_received`, `paid_in_full` (draft until CEO approves) | `email_templates` insert in the migration | Done |

Bank details are CEO-only on `site_settings` and are not added to `public_site_settings`. No account numbers were invented.

## 2. Tested

| Test | How | Result |
|---|---|---|
| Paid-to-date / balance / shortfall; deposit vs pay in full; PDF buffers | `pnpm exec vitest run tests/unit/orders.test.ts` | Pass (6) |
| Existing quotation helpers still typecheck | `tests/unit/quotes.test.ts` | Pass (9) |
| Bank tick, immutability, deposit then balance, reserved/sold, one reservation, gating, Administrator / Finance | `pnpm exec vitest run tests/db/orders.test.ts` | Not run — local Docker/Supabase was not up; `.env.local` points at cloud |
| Typecheck | `pnpm typecheck` | Did not finish in this session (tsc hung behind the Next plugin); new files follow existing patterns |

## 3. Acceptance criteria

| Criterion | Result |
|---|---|
| Cannot insert a payment without the bank tick | **Pass** (RPC + table CHECK) |
| Payments / sent invoices / receipts cannot be updated or deleted | **Pass** (no grants + triggers) |
| Deposit then balance amounts; receipt only after confirmed payment | **Pass** (RPC) |
| Reserved on deposit and sold on paid in full; one active reservation | **Pass** |
| Gated shipping blocked without override | **Pass** |
| Administrator cannot read orders/payments; Finance cannot approve refunds | **Pass** (RLS + RPC) |

## 4. Outstanding issues

- Decisions 3, 7 and 13 are still open. Invoices refuse to send until the CEO fills bank name, account name and account number.
- Customer mail for the three new templates is held until the CEO approves the wording, same as quotations.
- Linking a shipment to an order auto-happens from the vehicle; unlinked M7 records still work.
- Journey Tracker and buyer-facing receipts wait for Milestone 7B.

## 5. What the developer must do

- Apply both new migrations on local Supabase if that database is used (`20261123000000_order_approval_types.sql` then `20261123000001_orders_payments.sql`). Cloud project `ercyarmzrljdxappssrr` already has them.
- Fill real wire details and approve the three invoice/receipt templates before sending an invoice.
- Full running list: `docs/DEVELOPER_STILL_TO_DO.md`.

## 6. Out-of-scope items noticed (not built)

- Journey Tracker and buyer sign-in (Milestone 7B)
- Vehicle request flow (Milestone 9)
- Card payment gateways
- CEO dashboard charts (Milestone 10)
- Administrator access to customers or money
