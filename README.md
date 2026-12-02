Phase 5C.1N — audit tooling update only
Apply over Phase 5C.1M. No runtime or database changes; deployed build remains 20261202-global-05c1m.
20 exact reviewed records (translated expressions, language self-name, hidden toggle, internal state expressions). 20 remain: 18 UI review, 2 possible fragments. Strict review remains failed. The raw audit still lists 40. Review exceptions are tied to file, line, kind and text; re-review after source changes. No browser or native language review.
14 existing test scripts passed; three additional assertions for exact review matching passed.
Replace README.md, tools/review-localization.mjs, tools/reviewed-fragments.json, tools/localization-review.json, tools/test-localization-review.mjs.
