# Privacy and risk model

## The short version

**CSV mode:** everything happens in your browser. There is no API call with your financial data in it, no account, and no server that could be breached. The only network requests are for fonts and the static files that make up the app itself.

**Optional Lloyds link:** a separate local connector can ask TrueLayer for account and transaction data with read-only scopes. It runs only on your machine, never sees your bank password, and holds a small local queue until you add transactions in the browser. TrueLayer and your bank necessarily see the authorised request. Production fees and provider terms may apply.

## Data inventory

| Data | Where it lives | Leaves the device? |
| --- | --- | --- |
| Imported transactions | `localStorage` in this browser | No |
| Confirmed subscriptions | `localStorage` in this browser | No |
| Dismissed pattern keys | `localStorage` in this browser | No |
| Optional passphrase | Never stored; a derived AES-GCM key is held in memory only | No |
| Notification permission | Browser setting | No |
| Optional TrueLayer client secret | Connector process environment on your machine | Only to TrueLayer's token endpoint |
| Optional queued live charges | `connector/data/state.json` on your machine | Only from TrueLayer to your local connector |

The Lloyds link is off unless you start the connector and authorise a connection. Removing it locally clears the queue on this machine; it does **not** revoke consent at your bank.

## Threats considered

**1. Account takeover through stolen credentials.**
In CSV mode there are no credentials at all. In live mode TrueLayer handles bank sign-in, SubRadar never sees bank credentials, and the TrueLayer client secret stays in the local connector environment rather than the browser.

**2. Unwanted payment or cancellation.**
Mitigated by having no payment or cancellation scope. The app only reads CSV rows you chose to export, or read-only account/transaction data you explicitly authorised.

**3. Remote breach of a backend.**
There is no cloud backend or database. The repository is static files on GitHub Pages. The optional connector binds to `127.0.0.1`, checks the Host header and browser origin, uses a per-process local token, and verifies signed webhooks before trusting them.

**4. Someone reading the data on a shared computer.**
Partially mitigated by the optional lock. The lock uses PBKDF2-HMAC-SHA256 (150,000 iterations) to derive a 256-bit AES-GCM key. There is no password reset by design.

**5. Phishing from a "manage subscription" link.**
Mitigated by storing only official merchant domains, never a generated or user-supplied cancellation URL.

**6. False confidence.**
Mitigated in the interface: every suspect shows a confidence score, the copy calls the app a radar rather than a guarantee, and the setup steps tell you to still check your statement.

**7. Vendor lock-in or cost.**
The core app uses free standards and free hosting. Sandbox bank links are free; production TrueLayer/provider fees may apply. Nothing is paid for automatically by the app.

**8. Over-sharing through a live bank link.**
Mitigated by requesting only `accounts` and `transactions` — not `info`, `balance`, `payments` or cancellation permissions — and by keeping the connector local and opt-in. Revoke consent in your bank app when you no longer need it.

## Limits you should accept

- If you clear browser storage without exporting a backup, the data is gone.
- If you forget the lock passphrase, the data cannot be recovered.
- CSV mode cannot see a charge until you import a statement containing it. Live mode only knows charges in the date window you fetched; there is no unattended real-time watcher.
- Date parsing assumes day-first for ambiguous dates (`03/04/2026` means 3 April), which matches UK, India and Bangladesh conventions. If your bank uses US formatting, adjust the CSV before import.

## If you decide to share it with other people later

Do not simply add sign-up or turn the local connector into a hosted service. Aggregating other people's bank data is a regulated activity in the UK (FCA authorisation for account information services) and in India (Account Aggregator framework). Keep this personal until you have advice and the right permissions. India/Bangladesh live bank links are out of scope.
