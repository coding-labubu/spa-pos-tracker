# SpaTally Phase 4 — Marketing Automation Studio

## Included
- First-class owner navigation item for Marketing Automation.
- Premium plan gate consistent with existing Customer Care capability gating.
- Configurable Birthday, Membership Expiry, 30-day Win-back and 60-day Win-back campaign rules.
- Owner-triggered generation of persistent outreach tasks in existing application state.
- Customer email/SMS marketing consent fields in Customer 360; both default to false.
- Consent-aware channel selection and re-check before opening the email/SMS composer.
- Message templates support `{name}`, `{store}`, `{date}`.
- Task states: pending, contacted/sent (owner-confirmed), skipped.
- Uses existing saveState() persistence/audit environment; no new Firestore collection or cloud function.
- Responsive desktop/tablet/mobile layout; Chinese/English labels use uiText().

## Important operational boundaries
- This release does NOT send SMS or email automatically and does NOT run scheduled background jobs.
- The owner manually generates tasks, opens the native email/SMS composer, sends the message, then marks the task as contacted.
- Consent fields default to false. Do not enable consent unless the customer has explicitly opted in. Customers must be able to withdraw consent.
- Actual automated delivery, unsubscribe processing, provider webhooks, delivery status, scheduled execution, and campaign attribution require a compliant messaging provider and backend scheduler/function; they are not represented as implemented here.
- Win-back audiences are created only when an existing member has a determinable last-visit/order date through known explicit identity fields or member last-visit fields. Unmatched appointment names are not guessed.

## Data compatibility
No existing collections, document paths, security rules, Cloud Functions, payment records, membership balances, or appointment fields were migrated or renamed. Optional state/member fields added:
- top-level `marketingConfig`
- top-level `marketingTasks`
- member-level `marketingConsentEmail`, `marketingConsentSms`, `marketingConsentUpdated`

## Validation
- Existing 14 tests plus `tools/test-marketing-automation.mjs`.
- All app asset `.mjs` files checked with `node --check`.
- No live Firebase, Square, or browser end-to-end test performed.
