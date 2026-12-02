# Phase 5B.3.3D — Japanese, Korean & Thai localization
Build: 20261202-global-05b33d

Apply this incremental ZIP over Phase 5B.3.3C, preserving paths and all other files. No Firebase rules, Square worker, database or Cloudflare changes. The three runtime files change version markers only.

Replacement list: index.html, assets/app.mjs, assets/i18n.mjs, assets/locales/{ja,ko,th}.json, tools/test-asian-localization.mjs, tools/localization-audit.json, tools/master-coverage.json, README.md.

Added 100 translated master keys per language (300 total), preserving existing translations. Coverage: 441/978 each. Run `node tools/test-asian-localization.mjs`, `node tools/audit-localization.mjs`, `node tools/build-master-catalog.mjs`. All 13 test scripts and JS syntax checks passed locally. No browser, live deployment, payment, printing or native-speaker review performed. Strict audit remains outstanding (287 candidates, 198 uncatalogued pairs, 4 pending pairs). Rollback: restore corresponding files from previous release.
