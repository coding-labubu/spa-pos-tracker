# Phase 5B.3.2D — Spanish & Vietnamese localization
Build: 20261202-global-05b32d

Apply over Phase 5B.3.2C. Extract at repository root, retaining all other files. Replace index.html, assets/app.mjs, assets/i18n.mjs, assets/locales/es.json, assets/locales/vi.json, tools/test-spanish-vietnamese.mjs, tools/localization-audit.json, tools/master-catalog.json, tools/master-coverage.json. Commit and deploy via GitHub Pages; reload and verify build label. No Firebase or Square changes.

110 new translations per locale; 699/978 master keys each, 279 remaining each. Existing entries retained. English fallback remains. Version-only changes to runtime code. Translations are draft, not native-speaker reviewed.

Run node tools/test-spanish-vietnamese.mjs, node tools/audit-localization.mjs, node tools/build-master-catalog.mjs. All 12 existing test scripts passed locally. Audit: 0 structural errors, 287 candidates, 198 uncatalogued pair occurrences against legacy baseline. Strict audit remains incomplete. No live browser, Firebase, Square, printing or deployment tests performed.
