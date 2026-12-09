# Phase 8.2.1 — Require verified owner email for new tenant ledger

## Change
`tenantOwner(tenantId)` now requires all three conditions:
1. Firebase user is signed in.
2. `request.auth.token.email_verified == true`.
3. Requested tenant path is exactly `tenant_<request.auth.uid>`.

## Scope
Only the new owner ledger match `/pos_systems/{tenantId}` uses this helper. Legacy `COMFIGLOW` uses its separate legacy admin check and is unchanged. Employee portal and staff access rules are unchanged.

## Validation
The previously failing emulator test is the regression test for this rule. Re-run:
`npm run test:rules`

Expected result: the unverified owner read is denied. This change has not been tested against production Firebase and must not be deployed until the entire emulator suite passes.
