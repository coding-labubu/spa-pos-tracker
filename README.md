# Phase 5B.3.2E — Spanish & Vietnamese completion
Build: 20261202-global-05b32e

Replace the files in this ZIP at their existing relative paths. Keep all other repository files. Deploy to GitHub Pages and refresh the browser. No Firebase rules, Square worker or data migration changes.

Added 279 missing master keys to each of es.json and vi.json, preserving existing translations. Both now cover 978/978 master English keys. Translations are draft and not native-reviewed. Identical conventional abbreviations (e.g. min) are intentional.

Validation: all 12 tools/test-*.mjs scripts passed; node --check assets/app.mjs and assets/i18n.mjs passed. Audit: 0 structural errors, 287 candidates, 198 uncatalogued legacy pairs. Strict localization is not yet complete. No live browser, Firebase, Square or printing tests or deployment verification.

Run: node tools/test-spanish-vietnamese.mjs; node tools/audit-localization.mjs; node tools/build-master-catalog.mjs.
