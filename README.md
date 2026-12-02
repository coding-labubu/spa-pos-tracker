# Global Localization Phase 5B.3.3I
Build: 20261202-global-05b33i

Based on Phase 5B.3.3H. Added 35 missing master keys each to Japanese, Korean and Thai, preserving existing translations and fallback. Coverage: 646/978 each; 105 additions. Selected first 35 missing English keys in sorted order.

## Deployment
Extract ZIP into repository root and replace the matching paths. Keep all other files. No Firebase rules, Square worker or database changes. Commit and deploy GitHub Pages; refresh browser after deployment.

## Replacement list
- index.html
- assets/app.mjs
- assets/i18n.mjs
- assets/locales/ja.json
- assets/locales/ko.json
- assets/locales/th.json
- tools/test-asian-localization.mjs
- tools/localization-audit.json
- tools/master-coverage.json
- README.md

## Verification
All 13 tools/test-*.mjs scripts passed; app and i18n syntax checks passed. Audit errors 0; 287 candidate locations, 198 uncatalogued pairs, 4 pending pairs. Run node tools/test-asian-localization.mjs, node tools/audit-localization.mjs and node tools/build-master-catalog.mjs.

Limitations: no native-speaker review, live browser, Firebase, Square, printing or deployment tests. Strict localization acceptance remains incomplete.
