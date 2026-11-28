# Privacy and risk model

## The short version

Everything happens in your browser. There is no API call with your financial data in it, no account, and no server that could be breached. The only network requests are for fonts and the static files that make up the app itself.

## Data inventory

| Data | Where it lives | Leaves the device? |
| --- | --- | --- |
| Imported transactions | `localStorage` in this browser | No |
| Confirmed subscriptions | `localStorage` in this browser | No |
| Dismissed pattern keys | `localStorage` in this browser | No |
| Optional passphrase | Never stored; a derived AES-GCM key is held in memory only | No |
| Notification permission | Browser setting | No |

## Threats considered

**1. Account takeover through stolen credentials.**
Mitigated by having no credentials at all. There is no login, no bank connection, no card capture.

**2. Unwanted payment or cancellation.**
Mitigated by having no payment or cancellation capability. The app only reads a CSV you chose to export.

**3. Remote breach of a backend.**
Mitigated by having no backend. The repository is static files on GitHub Pages.

**4. Someone reading the data on a shared computer.**
Partially mitigated by the optional lock. The lock uses PBKDF2-HMAC-SHA256 (150,000 iterations) to derive a 256-bit AES-GCM key. There is no password reset by design.

**5. Phishing from a "manage subscription" link.**
Mitigated by storing only official merchant domains, never a generated or user-supplied cancellation URL.

**6. False confidence.**
Mitigated in the interface: every suspect shows a confidence score, the copy calls the app a radar rather than a guarantee, and the setup steps tell you to still check your statement.

**7. Vendor lock-in or cost.**
No paid service is used. GitHub Pages, Web Crypto, Notifications and the calendar format are free standards.

## Limits you should accept

- If you clear browser storage without exporting a backup, the data is gone.
- If you forget the lock passphrase, the data cannot be recovered.
- The app cannot see a charge until you import a statement containing it. Real-time bank alerts are out of scope here on purpose.
- Date parsing assumes day-first for ambiguous dates (`03/04/2026` means 3 April), which matches UK, India and Bangladesh conventions. If your bank uses US formatting, adjust the CSV before import.

## If you decide to share it with other people later

Do not simply add sign-up. Aggregating other people's bank data is a regulated activity in the UK (FCA authorisation for account information services) and in India (Account Aggregator framework). Keep this personal until you have advice and the right permissions.
