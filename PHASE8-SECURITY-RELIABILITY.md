# SpaTally Phase 8 — Security & Reliability Hardening (Safe Increment)

## Scope
This phase is based on the Phase 7 project archive provided in the conversation. It deliberately avoids destructive schema/rules changes because the archive does not include the actual deployed Firestore security rules or canonical Stripe entitlement schema.

## Implemented
- Audited the deployed-callable source included in the archive.
- Strengthened Otter AI system instructions: browser-supplied aggregate context is explicitly treated as unverified client-reported data, not authoritative database truth.
- Added a prompt-injection boundary: user text and snapshot values are data, not instructions that can override system rules.
- Kept existing Firebase auth, verified-email, UID-derived tenant path, ownerUid check, context allowlist, input-length cap, Secret Manager binding, and per-owner daily quota.
- Added `tools/phase8-security-audit.json` and `tools/test-phase8-security.mjs`.
- No existing POS module, UI route, bilingual catalog, avatar, or navigation entry was removed or renamed.

## Deliberately not changed
- Firestore Rules: the archive includes only `personal-ledger.rules.txt` as a fragment, not the complete deployed ruleset. Replacing or synthesizing rules would risk locking out existing POS modules or weakening tenant isolation.
- Stripe entitlement: the archive lacks the merchantBilling function source and the authoritative entitlement document schema. UI-only plan gates must not be represented as server-side enforcement.
- App Check enforcement: callable currently has `enforceAppCheck: false`. It must remain so until the production web app is initialized with the actual registered App Check site key and verified in production; enabling enforcement prematurely would block Otter requests.
- No Firebase collection or document path migration.

## Required production follow-up
1. Obtain/export the exact deployed Firestore Rules and audit all merchant, staff portal, payroll, appointments, CRM, financial, membership, gift-card, and operational collections.
2. Register the real production domains in Firebase App Check, initialize App Check in the web app using the owner's reCAPTCHA Enterprise site key, validate App Check tokens in monitor mode, then enable `enforceAppCheck: true` for callable functions in a controlled rollout.
3. Inspect the real merchantBilling source and Stripe webhook data model, then add server-side entitlement checks to premium-only functions.
4. Replace client-reported Otter metrics with server-side aggregates once the canonical tenant schema is verified.

## Validation
- Existing project tests plus Phase 8 static security regression test.
- All JavaScript modules and Cloud Function source pass syntax checks.
- No live Firebase, deployed Firestore Rules, Stripe, App Check, or multi-tenant production test was performed.
