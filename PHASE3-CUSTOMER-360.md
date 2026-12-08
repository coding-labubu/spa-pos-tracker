# SpaTally Phase 3 — Customer 360

Additive customer profile center built on the existing `state.members` records.

## Included
- Customer center shortcut from the main operations screen.
- Search existing member/customer records by name, phone, or email.
- Customer profile overview: membership tier, birthday, join date, expiry, discount, stored balance and points.
- Service preferences: preferred therapist, preferred service, pressure preference, tags and internal notes.
- Best-effort appointment/order history linkage using explicit customer/member identity fields already present in records.
- Profile edits use the existing `saveState()` cloud ledger pipeline and audit log.
- Failed/unconfirmed saves roll back the in-memory profile edits.
- Responsive desktop, tablet and mobile layout; Chinese/English strings use the existing `uiText()` localization mechanism.

## Data compatibility
No Firestore collection, document path, security rule, Cloud Function, payment record, or existing member field was migrated or renamed. New profile values are optional fields on existing member records:
`preferredTherapist`, `preferredService`, `pressurePreference`, `customerTags`, `customerNotes`.

The first release intentionally lists the existing `state.members` registry. It does not fabricate customer profiles from appointment-only names where the application does not yet have a verified canonical customer ID/contact relationship. Appointment/order counts are shown only when records contain matching explicit identity fields.

## Access and persistence
- Profile edits require the existing owner/cloud edit guard (`canEditTimer()`).
- Saving uses the existing cloud ledger save pipeline.
- No offline profile edit is claimed as saved.

## Validation
- Existing 13 localization/system tests pass.
- `tools/test-customer-center.mjs` validates feature wiring and responsive styles.
- All `assets/*.mjs` pass `node --check`.
- No live Firebase, Square, or browser visual end-to-end test was performed in this build.

## Navigation hotfix
Customer Center is now a first-class item in the owner sidebar/top navigation and in the mobile bottom navigation. The earlier dashboard shortcut remains available. Mobile navigation uses seven columns to include the new destination without removing existing entries.
