# SpaTally Phase 7 — Secure Otter AI Backend Foundation

## Included
- Added Firebase Functions v2 callable function `otterChat` in `functions/index.js`.
- OpenAI API key is read only from Firebase Secret Manager (`OPENAI_API_KEY`); no key is embedded in browser files.
- Uses the OpenAI Responses API (`POST /v1/responses`) with `store: false`.
- Authenticated Firebase owner required; email verification required.
- Tenant document path is derived from authenticated UID, never from client-supplied store path.
- Owner document must exist; ownerUid is checked when present.
- Context is allowlisted, numeric fields bounded, and contains aggregate operational data only (no client names, phone numbers, email addresses, payment details or raw appointment rows).
- Per-owner daily quota of 30 request allocations, stored under tenant `_otterUsage`.
- Read-only system instructions: model cannot claim it changed bookings, payments, payroll, customers or sent messages.
- Frontend sends a minimal aggregate snapshot and calls `otterChat`; if backend is not configured/deployed it falls back to the existing local intent assistant with an explicit explanation.
- Existing Otter avatar, movable launcher, local query intents, voice input and UI remain intact.

## Important production limitations
- The backend currently verifies Firebase authentication, verified email, and owner document scope. It does not yet independently verify Stripe/Premium entitlement because the current project archive does not include the merchantBilling Cloud Function source or a canonical server-side entitlement schema. The Premium UI gate is not a substitute for server-side entitlement enforcement. Before public rollout, connect the existing billing webhook/function to an authoritative server-side entitlement check.
- Firebase App Check is not enforced in this first backend foundation; enable and configure App Check before broad public rollout.
- This phase supports generative text answers only. It does not expose business mutation tools. All responses remain advisory/read-only.
- The OpenAI API key, model availability, Firebase deployment and billing are account-specific setup items and cannot be completed without the owner's credentials and project access.
- Do not place the OpenAI key in index.html, app.mjs, GitHub Pages, or any public repository.

## Deployment
1. In the Firebase project, configure Functions source as `functions` in the existing `firebase.json` (merge; do not overwrite other hosting/emulator settings).
2. Run `firebase functions:secrets:set OPENAI_API_KEY` and enter the API key in the CLI prompt.
3. From project root run `cd functions && npm install && cd ..`.
4. Deploy only the new callable: `firebase deploy --only functions:otterChat`.
5. Ensure Firebase Functions billing/Blaze requirements and OpenAI API billing/access are configured.
6. Sign in with a verified owner account and test Otter AI.
7. Check Firebase Functions logs and Secret Manager configuration if the client falls back to local mode.

## Validation
- Existing 18 project test scripts plus `tools/test-otter-secure-backend.mjs`.
- JavaScript module syntax checked.
- Backend syntax checked with Node.
- No live Firebase deployment, OpenAI request, or browser E2E test performed.

### `firebase.json` merge example
If the existing `firebase.json` does not yet define Functions, add this property while preserving the existing `hosting`, `firestore`, `storage`, and emulator settings:

```json
{
  "functions": {
    "source": "functions",
    "codebase": "default",
    "runtime": "nodejs22"
  }
}
```

If it already has a `functions` entry, merge the `source`, `codebase`, and runtime settings into the existing entry rather than adding a duplicate.
