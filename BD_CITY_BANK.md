# Bangladesh City Bank transaction-alert experiment

**Branch:** `experiment/bd-city-bank-alerts`  
**Status:** blocked on official, consent-based API access. No integration code is included yet.

`main` remains the published CSV + UK TrueLayer app. This branch is for researching a **real** City Bank PLC (Bangladesh) transaction-alert path without weakening the trust model.

---

## Non-negotiable constraints

A real integration will only be built if the bank or an authorised aggregator provides a documented API. This branch will not use:

- Citytouch / net-banking login credentials;
- OTP interception or session replay;
- scraping a customer banking portal;
- reading or intercepting SMS alerts;
- card numbers, payment scopes, or automatic cancellation;
- an undocumented or personal-use-only endpoint.

Those routes would violate the original privacy goal and, in Bangladesh, would sit in a weak regulatory area.

---

## What the public sources show (28 November 2026)

1. **No public third-party AIS API was found for City Bank.** Open Banking Tracker lists City Bank PLC with no developer portal and no AIS/PIS API.
2. **Bangladesh open banking is still forming.** Bangladesh Bank announced plans for guidelines/standard APIs by June 2026, but a later legal review still describes no single open-banking statute. Sharing customer data with a fintech rests on contract, consent, Bangladesh Bank expectations, and data-protection law.
3. **City Bank's public channels are customer-facing, not third-party APIs.** Citytouch, WhatsApp Banking, eStatement/eAlert and SMS Alert are described in customer terms. The terms explicitly say alerts are for the customer's reference and are not conclusive evidence of a transaction; the bank may change or withdraw the service.
4. **The discoverable City Bank API is remittance-only.** The public `NRBMS` API documentation concerns remittance requests from exchange houses. It is not an account-information or transaction-alert API and is not suitable for this app.
5. **SMS parsing is not a bank integration.** A third-party app can parse City Bank SMS alerts on-device, but that requires broad SMS permission, depends on non-conclusive customer messages, and was explicitly out of scope. It is not used here.

---

## What is needed before code is written

Please provide one of these:

1. **Official City Bank API documentation** for account information or transaction webhooks, including sandbox/base URLs, auth model, scopes, and rate limits; or
2. **An authorised aggregator's Bangladesh coverage documentation** that includes City Bank and permits personal, read-only use; or
3. **Written confirmation from City Bank** of a developer/sandbox route for a personal, read-only subscription tracker.

Also needed:

- exact consent screen wording and data fields;
- whether alerts are pushed by webhook or must be polled;
- cost, contract, and regulator responsibility;
- how consent is revoked;
- whether a single-user, non-commercial app is permitted.

---

## Proposed shape once an official route exists

If an API is made available, the implementation should mirror the UK connector's boundaries:

- a separate local connector under `connector/bd-city-bank/`;
- credentials only in environment variables, never in the browser;
- read-only account/transaction scope, no payment or cancellation permission;
- signed webhooks verified against published keys, or a narrow read-only poll with rate-limit care;
- debits normalised with `connector/normalize.mjs` into the same local queue used by CSV and TrueLayer charges;
- local-only import into the PWA, with matched-charge alerts;
- clear documentation that local disconnect is not consent revocation.

No endpoint, payload, or auth flow should be guessed. An invented integration would be worse than no integration.

---

## Next step

Send the official API docs or a link to the bank/aggregator developer portal. Once those exist, this branch can implement the adapter and tests without touching `main`.
