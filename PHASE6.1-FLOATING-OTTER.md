# SpaTally Phase 6.1 — Floating Otter AI Launcher

## Changes
- Removed Otter AI from the primary navigation.
- Added a circular Otter mascot launcher inside the authenticated app shell, so it appears after the user enters the store workspace rather than on the login screen.
- Launcher stays fixed above page content and can be dragged with mouse or touch.
- Position is clamped to the visible viewport and saved in browser localStorage for the current browser/device.
- Clicking (without dragging) opens the existing Otter AI assistant.
- Added keyboard focus styling, mobile safe-area spacing and reduced-motion support.
- Updated mobile navigation grid from nine to eight columns because Otter is no longer a navigation destination.

## Compatibility
- Reuses the existing `otterOpen()` assistant workflow.
- No changes to Firebase, Firestore Rules, Cloud Functions, payment, staff, appointment, customer or marketing data.
- No new external libraries.

## Validation
- 18 project test scripts pass.
- All `assets/*.mjs` pass `node --check`.
- Browser drag behavior and visual positioning have not been manually tested in a live browser; verify on desktop and touch devices after deployment.
