# SpaTally Phase 6 — Otter AI Assistant

## Included
- First-class navigation entry: Otter AI.
- Premium plan gate and owner/cloud access guard, consistent with existing owner tools.
- Conversational interface with Chinese/English prompts and suggested queries.
- Read-only local intent matching for:
  - today's counted revenue and completed order count
  - current active service timers and remaining minutes
  - today's appointments and incomplete statuses
  - top service by recorded order revenue
  - top therapist by recorded order revenue
  - current month revenue
  - last 7/30 days revenue and tips
  - customer/member profile counts and explicit marketing-consent counts
  - dispatch active-timer count
- Shortcut actions to existing appointments, dispatch, Customer Center, and AI Business Insights.
- Optional browser-native speech recognition using SpeechRecognition/webkitSpeechRecognition where supported.
- No writes, payments, bookings, cancellations, messages, or external AI calls.

## Important capability boundary
This is a local deterministic intent assistant, not a generative LLM or autonomous agent. It answers supported question patterns from the loaded merchant state. Unsupported questions are acknowledged rather than fabricated. Speech recognition depends on browser support and user microphone permission. No audio is stored by this application code.

A true generative AI integration requires a secure server-side model adapter, protected API credentials, merchant-scoped authorization, strict tool schemas, confirmation gates for writes, audit logging, rate limits, and privacy controls. Never place model API keys in browser JavaScript.

## Data and safety
- Revenue queries use the existing `computeRevenueBreakdown()` and merchant revenue rules.
- Customer answers use existing member records.
- Appointments and active timers are read from current merchant state.
- Premium and owner/cloud access guards are applied before opening.
- Existing functions are opened through their current workflows; the assistant itself remains read-only.

## Compatibility
No Firestore collection, document path, rules, Cloud Function, payment, membership, appointment or employee schema was migrated or renamed.

## Validation
- 17 project test scripts pass.
- All `assets/*.mjs` pass `node --check`.
- No live Firebase, Square, browser microphone, or visual end-to-end test was performed.
