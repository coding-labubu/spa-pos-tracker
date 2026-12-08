# SpaTally Phase 6.2 — Supplied Otter Avatar

## Changes
- Replaced the floating launcher’s inline mascot drawing with the exact user-uploaded `可爱水獭吉祥物图标(1).png`, stored as `assets/otter-mascot.png`.
- The launcher remains circular, movable by mouse/touch, position-persistent, and opens the existing Otter AI assistant on click.
- Reused the same uploaded avatar in the Otter AI chat welcome header for visual consistency.
- Preserved the no-navigation-entry design.
- Added image sizing, circular clipping, and warm neutral border/shadow styling.
- Updated asset cache-busting identifiers.

## Compatibility
No Firebase, Firestore Rules, Cloud Functions, payments, appointments, staff, customer or marketing data changes.

## Validation
- All project test scripts and JavaScript syntax checks run below.
- No live browser visual test was performed; verify image rendering and drag behavior after deployment.
