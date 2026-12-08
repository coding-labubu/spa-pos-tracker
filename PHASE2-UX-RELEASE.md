# SpaTally UX Phase 2 — Release Notes

Build: 2026-12-08-ux-phase2
Base: SpaTally-UX-Phase1-20261208.zip

## Scope
This release is a presentation and responsive-layout refinement of the existing SpaTally application. It does not replace or remove existing modules, controls, navigation actions, event handlers, Firebase paths, Firestore fields, payment flows, permission checks, or localization resources.

## Updated files
- `assets/light-premium.css`: unified SpaTally visual system and responsive refinements for the desktop workspace, navigation, overview metrics, dispatch board, service timer cards, appointment center, settings, tables, checkout/payment modal, forms, and mobile/tablet layouts.
- `index.html`: updated the stylesheet cache version to `20261208-ux-phase2` so browsers load the new design.

## UX changes
- Shifted the visual palette to a calm spa-oriented forest/sage green with consistent surfaces, borders, typography, radii, and shadows.
- Refined the desktop side navigation and active state without changing its existing destinations or click handlers.
- Improved overview KPI hierarchy and spacing.
- Improved therapist quick selection, dispatch table readability, service selection tiles, and timer card hierarchy.
- Made appointment controls more consistent and kept calendar overflow contained within the calendar viewport.
- Improved settings accordions, management tables, and checkout payment-method selection states.
- Refined mobile/tablet spacing and checkout modal layout while retaining the existing mobile navigation behavior.

## Verification performed
- All 13 existing `tools/test-*.mjs` scripts passed.
- All `assets/*.mjs` files passed `node --check`.
- CSS brace-balance and key HTML structural sentinel checks passed.

## Not verified in this release
- Live Firebase authentication, Firestore reads/writes, cross-device synchronization, and security rules.
- Square Sandbox or production payment processing.
- Real-device visual regression on iPhone, iPad, Android, and desktop browsers.
- Screen-reader usability and browser-specific calendar drag/drop behavior.

## Deployment
1. Back up the currently deployed repository and Firebase configuration.
2. Replace the project files with this ZIP's contents, preserving any deployment-specific files not included in the archive.
3. Commit and push to the existing GitHub Pages deployment branch.
4. Hard-refresh the browser or open a private window to avoid cached styles.
5. Verify login, all six main navigation destinations, appointment day/month/resource views, dispatch controls, timer actions, checkout methods, settings, and employee portal.
6. Run a separate Square Sandbox and multi-device regression before using the release for live business operations.

No Firestore Rules or Cloud Functions deployment is required for this CSS-only release.
