# Milestone 8 QA status

**Status: Incomplete — live integration checks are blocked by the local environment.**

## Implemented

- Enquiry list links and detail-page return links preserve the active status, search, owner, type, and date filters.
- A failed manual reply can be retried by atomically changing its existing communication record from `failed` to `pending`, retaining duplicate-send protection.
- Added browser coverage for general and vehicle-information enquiries, automatic acknowledgements, classification, customer/reference search, status and owner updates, context-preserving navigation, manual email preview/delivery/history, failed-send retry, and duplicate-send protection.
- Extended quote browser checks for enquiry classification, vehicle association, acknowledgement uniqueness, sent email, and quote-to-enquiry relationship.
- Added browser coverage for order confirmation, invoice, and payment receipt previews and sends, including that recording a payment does not automatically send a receipt.
- Centralized Mailpit polling and added shared email-branding/responsive-layout assertions.
- Upgraded Next.js from 16.4.3 to 16.5.0 after the previous version's security advisory blocked the build; enabled the `security` agent-upgrade policy.

## Files changed

- `src/app/ceo/enquiries/actions.ts`
- `src/app/ceo/enquiries/page.tsx`
- `src/app/ceo/enquiries/[id]/page.tsx`
- `tests/e2e/enquiries.spec.ts`
- `tests/e2e/orders.spec.ts`
- `tests/e2e/quotes.spec.ts`
- `tests/helpers/mailpit.ts`
- `tests/unit/quotes.test.ts`
- `playwright.config.ts`
- `package.json`
- `pnpm-lock.yaml`
- `next.config.ts`
- `docs/MILESTONE_8_QA.md`

No database migration was required.

## Validation

- `pnpm typecheck` — passed.
- `pnpm exec vitest run tests/unit` — 66 tests passed.
- `pnpm exec vitest run tests/unit/quotes.test.ts` — 15 tests passed.
- ESLint on changed source and test files — passed.
- Playwright test discovery — passed; 17 tests discovered, including the new enquiry and order workflows.
- `pnpm install --frozen-lockfile` — passed; dependencies are up to date.
- `pnpm exec next --version` — Next.js 16.5.0.
- `pnpm build` — passed, including compilation, TypeScript, static page generation, and route collection. Google Fonts DNS retries were logged, but the build completed.
- Focused enquiry/order Playwright run — both tests stopped at staff authentication with `fetch failed` while connecting to local Supabase. They did not reach the application workflows.

## Remaining

- Start local Supabase (Docker Desktop's Linux engine was unavailable) and rerun the enquiry, quote, order, payment, database, and full E2E suites. Until then, the end-to-end behavior is not verified and this milestone must not be marked complete.
- Browser-preview responsiveness was asserted at mobile width; Gmail and Outlook were not independently exercised in this environment.
