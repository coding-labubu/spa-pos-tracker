# SpaTally Phase 8.5 — Otter AI Security Audit

## Reviewed
- `functions/index.js` Otter callable.
- `assets/app.mjs` Otter launcher and client Premium gate.
- `assets/merchant-billing.mjs` client billing status call.
- Existing Firebase Secret Manager binding and per-owner usage documents.

## Implemented
- Daily quota transaction now returns actual usage count.
- `remainingToday` now reports the correct remaining count rather than a constant 29.
- Invalid/negative quota counters fail closed.
- Added bounded `maxInstances: 10` and `concurrency: 10`.
- Added eight static regression checks in `tools/test-phase8.5-otter-security.mjs`.

## Confirmed security properties
- Firebase authentication required.
- Verified email required.
- Tenant path derived from authenticated UID, not request payload.
- Existing ownerUid mismatch rejected when ownerUid exists.
- OpenAI API key is a Firebase Secret Manager binding, not browser code.
- Question length capped at 500 characters.
- Aggregate context is allowlisted and treated as untrusted/client-reported.
- Per-owner daily quota uses a Firestore transaction.
- Otter is read-only and does not claim to perform business actions.
- Client UI gates Otter behind Premium.

## Two important production blockers — deliberately not guessed
1. **Server-side Premium entitlement:** the supplied project archive contains the client billing UI but not the `merchantBilling` Cloud Function source or canonical Stripe entitlement schema. A browser-side Premium gate can be bypassed by calling `otterChat` directly. Do not claim Premium is server-enforced yet. Obtain the deployed merchantBilling source and authoritative subscription data shape before implementing a server check.
2. **App Check:** `enforceAppCheck` remains false because the web client has no confirmed App Check initialization/site key in this archive. Enabling enforcement before configuring the actual production domain would block legitimate users. Register and initialize App Check, verify monitor-mode traffic, then enable enforcement deliberately.

## Data integrity limitation
Otter currently receives a browser-provided aggregate snapshot. It is now clearly labeled unverified; it is not authoritative business data. A future server-side aggregate query must be built only after the real business collection schema and query indexes are confirmed.

## Run
`node tools/test-phase8.5-otter-security.mjs`

This is a static regression suite, not a live Firebase/Stripe/OpenAI penetration test.

## Deployment
This archive contains the updated `functions/index.js`. It does not include the production merchantBilling source. Deploying only `otterChat` does not solve the two blockers above. Review and test before deployment.
