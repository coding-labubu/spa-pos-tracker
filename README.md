# Phase 5B.1 — Master Translation Catalog (development tools)
Based on the retained Phase 4C.4 + 5A source, whose audit summary matches the user's terminal output. No live repository verification. No runtime changes.
Copy the four files in tools/ into the existing project; keep all other files. Requires Phase 5A audit-localization.mjs and Node 18+. README is documentation only.
Run from project root:
  node tools/build-master-catalog.mjs
  node tools/test-master-catalog.mjs
  node tools/test-localization-audit.mjs
Master catalog groups exact Chinese/English pairs with deterministic content-derived IDs (IDs change if wording changes), preserving distinct meanings and source locations. 830 entries, 808 unique English strings, 4 pending fragment occurrences, 418 candidate groups / 457 locations. Candidates are NOT approved translations; inspect before runtime integration. No live customer data accessed. Review reports before publishing publicly. Coverage counts exact nonempty keys, not translation quality. Existing runtime catalogs and strict audit are unchanged; strict still fails. No browser, Firebase, Square tests or deployment performed. No API calls. Next: review candidates and integrate explicit system-only labels, then extend translation pipeline to master catalog.
