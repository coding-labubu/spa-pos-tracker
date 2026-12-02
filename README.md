# Phase 5B.3.2A — Spanish & Vietnamese
Build 20261202-global-05b32a. Requires Phase 5B.3.1.
Copy all files in this incremental ZIP to the same paths in the repository. Keep other files. No Firebase rules, database or Square changes.
Adds 140 translations per language (180 → 320 of 978); remaining 658 each. Existing translations retained. Missing entries fall back to English. Draft translations, not native-speaker reviewed. Runtime source changes are cache/version strings only.
Run `node tools/test-spanish-vietnamese.mjs`, `node tools/audit-localization.mjs`, `node tools/build-master-catalog.mjs`. All existing test scripts passed locally; no live browser, Firebase or payment testing. Strict audit still fails due to outstanding localization gaps.
