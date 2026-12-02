# Phase 5C.1G — partial cleanup / 部分清理更新
Build: 20261202-global-05c1g. Base: Phase 5C.1F.
Copy ZIP files to identical repository paths; retain all other files. No Firebase, Square or data migration changes. Back up current repository before replacing.
Added exact static catalog mappings and 25 new English keys with six extended-language translations. Existing static localization mechanism is used; no browser verification. Some labels use shorter existing translations.
Audit: 124 needs-ui-review, 15 possible-code-fragment, 175 runtime-covered, zero structural errors; strictPassed=false. Master: 1003 unique English keys, 1094 entries, six extended packs 1003/1003. 14 test scripts and app/i18n syntax checks passed. No live browser, payment, database, native speaker or printing verification. This is NOT the complete 181-record cleanup.
Commands: node tools/audit-localization.mjs; node tools/build-master-catalog.mjs; node tools/build-runtime-catalog.mjs; node tools/review-localization.mjs --strict (expected nonzero until remaining review is complete).
