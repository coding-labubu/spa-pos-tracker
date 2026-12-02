# Phase 5C.1D — Dynamic localization cleanup
Build: 20261202-global-05c1d

Deploy by overlaying the ZIP paths onto Phase 5C.1C. Keep all other files. No database migration, Firebase rules or Square Worker changes.

27 targeted source substitutions: appointment editor labels/title/placeholder, staff portal prompts, gift purchaser/email, revenue inclusion, opening hours and shift date. Existing translation keys reused; no changes to stored values or payment logic intended.

Validation: 13 local test scripts passed; app and i18n syntax checked. Audit: 212 candidates, 186 legacy uncatalogued pairs, 0 errors, 978/978 master coverage for each locale. Remaining candidates require review; legacy pair count rose because explicit calls use master keys. No browser, live Firebase, Square, print or deployment test. No native-language review.

Run node tools/audit-localization.mjs, node tools/build-master-catalog.mjs, node tools/build-runtime-catalog.mjs and each tools/test-*.mjs after overlay. Verify appointment editor and staff portal in all languages before production.
