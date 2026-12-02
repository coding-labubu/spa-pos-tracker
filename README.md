# Phase 5C.1E — Localization review tooling
Based on Phase 5C.1D. Development tooling only; production build remains 20261202-global-05c1d. No application or database changes.

Replace/add these files at repository root:
- tools/review-localization.mjs
- tools/test-localization-review.mjs
- tools/localization-review.json
- README.md (release notes; preserve your existing project README if desired)

Run `node tools/review-localization.mjs` and `node tools/test-localization-review.mjs`. The optional `--strict` currently exits 1 intentionally. All 14 existing/new test scripts passed locally. 186 legacy uncatalogued calls have exact runtime pairs and nonempty translations in all six extension packs; 197 candidates require UI review and 15 are possible code fragments. No candidate is waived by strict mode. Classification is heuristic, not a parser; coverage does not prove translation quality or browser rendering. No live browser, Firebase, Square, printing or deployment testing. No Firebase rules or worker changes required.
