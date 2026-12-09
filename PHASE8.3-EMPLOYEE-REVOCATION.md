# SpaTally Phase 8.3 — Employee Identity & Offboarding

## Implemented
- Audited the employee portal and found `employeeIdentity()` did not check `portalDisabled`, unlike payroll and timer access helpers.
- Added a `portalDisabled` check to employee portal reads.
- Preserved backward compatibility: missing `portalDisabled` is treated as false (active).
- Store owners can still read/manage the portal record and disable employees.
- Employees cannot modify `portalDisabled`; employee updates remain limited to one-time UID binding.
- Added two Firestore Emulator tests for offboarding and self-reactivation prevention.

## Security behavior after fix
When a store owner sets `portalDisabled: true`, Firestore Rules deny subsequent employee reads to:
- their own email portal projection,
- staff timer board (already enforced by `timerAccessMember`),
- their own payroll statement (already enforced by `boundEmployee`).

The employee Firebase account itself is not deleted or globally disabled. Access is revoked for this store through the portal membership record. If the same Firebase identity has another legitimate store membership, that other store is unaffected.

## Validation
- Test suite now contains 12 tests.
- Source syntax checks are run before packaging.
- Must run `npm run test:rules` in the user's environment to verify against the Firestore Emulator before deployment.
- No live Firestore Rules deployment, Firebase Auth user deletion, token revocation, or production data changes performed.
