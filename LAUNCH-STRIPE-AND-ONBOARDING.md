# SpaTally onboarding and Stripe launch

## Frontend package

Build 20261207-onboarding opens a plan chooser for a newly initialized merchant. Free continues to the dashboard with no payment method. Business and Premium can use hosted Stripe Checkout if the deployed billing callable enables that merchant. Existing accounts can view the same comparison from Business settings → Software subscription and billing. Dashboard plan gates now open that comparison in context. Staff verification is unchanged. Square Terminal remains a separate customer payment flow.

| Plan | Monthly | Yearly | Yearly savings |
|---|---:|---:|---:|
| Free | $0 | $0 | — |
| Business | $49 USD | $499 USD | $89 vs. 12 monthly payments |
| Premium | $99 USD | $999 USD | $189 vs. 12 monthly payments |

The app offers monthly first. The yearly view shows the full yearly amount and billing cadence. The Business card is visually emphasized for teams. Free remains available during billing lookup and after billing errors.

## Deployment order

1. Export the currently deployed Firebase Functions source, Firebase rules, and billing collection schema. The upload has frontend code and a personal-ledger rules sample. It does not have the active tenant rules or deployed merchantBilling source. Preserve the existing Stripe customer-to-merchant association and existing subscriptions when adding the new prices. Do not redeploy a guessed database schema or replace the existing rules with the sample.
2. Deploy the frontend first to a staging URL with a staging Firebase project or isolated test merchants. The changed files are index.html, assets/app.mjs, assets/merchant-billing.mjs, assets/plan-picker.mjs, and assets/plan-picker.css. The included application directory is a complete copy of the uploaded frontend plus those changes. Keep the existing filenames and directory structure on your host. The change does not deploy a Firebase function or modify production data.
3. In a Stripe sandbox, create two products and four recurring USD Prices, or reuse matching monthly Prices. Set Business to 4900 cents / month and 49900 cents / year. Set Premium to 9900 cents / month and 99900 cents / year. Save the IDs by environment as server configuration. Keep Stripe and webhook secrets in Firebase Secret Manager. Free requires no Stripe Price.
4. Update the existing us-central1 merchantBilling callable using the contract below. Make the server derive the merchant from the Firebase-authenticated UID and canonical tenant ownership. Validate store initialization, reject employee identities, rate-limit billing creation, and keep any new billing and entitlement records writeable only by the server. The new UX does not require a verified sign-in. Confirm active tenant rules allow the owner to initialize their own store in-session and review any existing billing email gate. A strict verified-email rule in the current backend will still block whichever operation it protects. Change that policy deliberately and preserve verified-email protection for actions that still require it. Do not relax merchant ownership checks.
5. Configure Stripe Customer Portal with all four prices, invoice history, payment-method updates and plan changes. Confirm the exact proration shown for changing tier or cadence. Choose a documented downgrade and cancellation policy and test it. Stripe Portal currently serves as the path for a paying Business account to change to Premium. Check its available prices before launch.
6. Reconcile subscriptions server-side from signed Stripe webhook events. Use the raw request body to verify the signature. Use Stripe customer and subscription IDs to resolve the merchant. Re-fetch current state as needed for duplicate and out-of-order events. Handle Checkout completion, subscription creation/update/deletion, invoice paid and payment failed. A successful return URL alone does not grant access. Test that repeated deliveries are safe and that cancellation remains effective through the chosen access period. Reconcile a stuck Checkout from authoritative Stripe state.
7. Enforce entitlements in the backend before offering paid access publicly. Persist server-owned plan, billing state, Price ID and effective service period. Audit owner and staff mutations that can create employees, start concurrent timers, create group appointments, issue gift cards, save products, or run premium actions. Move operations that need cross-record counts or external calls through a server transaction or trusted callable. Keep tenant checks on reads as well as writes. Test that existing sessions, payroll history and other historical records remain usable under the selected downgrade policy.
8. Run the acceptance matrix below. After all entries pass, create separate matching live Prices, configure the live Portal and webhook endpoint, set live secrets and verify live Firebase environment settings. Keep staging isolated. Publish the matching frontend build only with the correct live configuration. Review payment status and webhook delivery after the first live signup.

## Callable contract

| Action | Browser sends | Server behavior |
|---|---|---|
| status | action: status | Returns plan, status, testMode, canManage, pendingPlan and cancellation details where present. Return checkoutIntervals: true only when the merchant can use all four exact recurring Prices and the callable handles interval. Filter sensitive IDs from the response. |
| checkout | action: checkout, plan: business or premium, interval: month or year when supported | Server chooses the Price ID from the allowlist and creates a subscription-mode Stripe Checkout Session for the authenticated owner’s existing or newly provisioned Stripe Customer. Resume the same pending session for that merchant if needed, and preserve the original price. Return url. |
| portal | action: portal, plan: null | Resolve the customer using the server-side merchant link and return a hosted Stripe billing portal URL. |

Preserve the monthly behavior when the callable returns no interval capability. The UI blocks new yearly purchases against the legacy contract. Return stable error messages already supported by the frontend such as verified-owner-required, store-required, checkout-pending, subscription-exists, checkout-closed and retry-billing. Validate the redirect origin in server configuration. Return to the existing URL with billing=returned or billing=canceled so the app reopens billing and fetches fresh status.

Prevent duplicate subscriptions via a server-side reservation and Stripe idempotency. A repeat click or request from a second device should resume an open Checkout or direct an existing subscriber to the Portal. Only server state may grant access. The current client recognizes Business or Premium when billing status is active or trialing. This build does not add a payment-failure grace policy.

Suggested monitoring includes duplicate sessions, unmatched Stripe customers, webhook errors and delivery delays, successful charge without activated access, unexpected downgrades, and signup-to-plan-choice and plan-choice-to-Checkout completion. Use aggregate counts and omit payment details from app analytics.

## Release acceptance

| Scenario | Expected result |
|---|---|
| New merchant on desktop and phone | Signup stays signed in, initializes its own empty store and shows Free, Business and Premium. Start Free works even when billing is unavailable. English and Chinese labels and touch targets are usable. |
| Existing owner and employee | Existing merchant logs in normally. Staff verification, store isolation and employee portal behavior remain intact. Check failed initialization can recover after a retry. |
| All four paid prices | Stripe shows the actual advertised USD amount and recurring interval. Return lands on billing. Plan and access update on a second device once server status updates. |
| Cancel or close Checkout | The merchant can return to Free or resume the original checkout without creating a duplicate. Two tabs cannot create two subscriptions. |
| Failed first payment and delayed events | Free access remains. Successful payment eventually provisions the right plan once. Simulated webhook retries and reordered events preserve the correct plan. |
| Paid merchant switches tier or interval | Portal displays the correct price and proration. Status, entitlement and invoice agree after return. |
| Renewal fails, cancellation or downgrade | The account follows the documented access policy. Confirm editing restrictions, seat limits, preservation of historical data and ability to settle existing sessions. |
| Plan limit boundaries | Test seats 1/2, 8/9 and 25/26, plus simultaneous timers, group operations and premium gates. Use independent test merchants and verify server-side enforcement. |

Local verification covers JavaScript syntax and the existing 13 repository scripts. Live Firebase signup, Stripe sandbox or live payment, webhook delivery, and tenant-rule enforcement are not covered by this package. No production deployment or account/payment activity was performed.
