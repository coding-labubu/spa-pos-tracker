# Phase 5B.3.3C — Asian localization
Build: 20261202-global-05b33c

Apply over Phase 5B.3.3B, preserving all other files. Replace the paths in this ZIP (README is documentation only). No Firebase, Square or database changes. Refresh after GitHub Pages deployment and check the build label.

Added 76 translations per language (Japanese, Korean, Thai), 228 total, preserving existing entries. Each covers 341/978 master keys; missing keys fall back to English. Focus: employee, appointment, discounts, gift card redemption, input validation and equipment.

Validation: all 13 tools/test-*.mjs scripts passed; node --check assets/app.mjs and assets/i18n.mjs passed. Audit: zero structural errors, 287 candidates, 198 legacy uncatalogued calls, 4 pending pairs. Native review, live browser, Firebase, Square and printing not tested. Strict localization not passed.

Run: node tools/test-asian-localization.mjs; node tools/audit-localization.mjs; node tools/build-master-catalog.mjs.
