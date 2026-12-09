# SpaTally Phase 8.4 — Financial & Payroll Security

## Findings and changes
- Reviewed Firestore Rules for `tips`, `expenses`, `serviceFees`, `memberships`, `receipts`, and payroll.
- The operational financial-record match previously authorized new-tenant owners with UID equality alone. It now requires `verifiedOwner(businessId)` (signed-in UID matches tenant and email is verified).
- The payroll parent record's owner check now also requires `verifiedOwner(businessId)`.
- Legacy COMFIGLOW admin access is preserved exactly.
- Employee access to their own payroll item remains governed by the existing verified-email + UID + employeeId + portalDisabled binding checks.
- No app data schema or application UI changed.

## New tests
The Firestore Emulator suite now contains 15 tests, including:
- Verified owner reads financial records.
- Employee cannot read financial records.
- Other tenant cannot read financial records.
- Employee cannot create/update/delete expenses.
- Unverified owner cannot read new-tenant financial records or payroll parent records.
- Existing payroll and COMFIGLOW compatibility tests remain.

## Important observations
- The generic operational/financial record rule currently permits owner delete for the allowed groups. This phase does not remove owner deletion because the app may rely on explicit owner cleanup flows. Before tightening it, map actual delete workflows and audit-log/soft-delete behavior.
- Firestore Rules do not make a successful Square charge atomic with a Firestore write. Payment idempotency and refunds must also be enforced in trusted server functions and Square webhook handling; this phase only audits database access.
- Owner authorization is tightened only for the generic operational record match and payroll parent records; other business subcollections with their own local owner helper need separate review.
- No production deployment has been performed.

## Run
`npm install`
`npm run test:rules`

Run against Firestore Emulator only. Do not deploy until all tests pass and the full set of owner paths is reviewed.
