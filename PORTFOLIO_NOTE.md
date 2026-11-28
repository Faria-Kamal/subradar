# SubRadar — portfolio copy

## Card copy

> **SubRadar — local-first subscription radar**
>
> I built this to catch recurring charges I kept forgetting. It reads a bank CSV, flags trials that turned into paid plans, predicts the next renewal and exports reminders. Local-first, with an optional read-only Lloyds link.

## Case study

> I built SubRadar after repeatedly finding small recurring charges I had forgotten about. The tool imports a bank statement CSV, normalises merchant descriptors, clusters charges by amount and cadence, and flags patterns I have not confirmed. A trial-detection rule catches a very small first charge followed by the regular price.
>
> Trust was the design constraint. The core app has no account, no cloud backend, no card data and no payment permissions. Data stays in browser storage, with optional AES-GCM encryption, JSON backup and a one-click wipe. Renewal reminders are exported as an `.ics` calendar file because that is more reliable than a background notification on a phone.
>
> I later added an opt-in local link for my Lloyds account. It uses TrueLayer Data v3 with read-only `accounts` and `transactions` scopes, keeps credentials out of the browser, verifies signed webhooks, and queues charges locally for review before I add them. It runs only on my machine; the public demo remains CSV-only.
>
> The detection logic is a pure JavaScript module tested with Node's built-in test runner. The app is a static PWA, so hosting is free on GitHub Pages and it works offline after the first load.

## Links

- Repo: https://github.com/Faria-Kamal/subradar
- Demo: https://faria-kamal.github.io/subradar/
- GitHub Pages: enabled from `main` / root
- The demo loads fictional data only.

## Facts worth keeping straight

- Detection is rule-based and deterministic, not a trained model.
- The public demo is CSV-only. A local Lloyds link cannot run from GitHub Pages.
- Alerts happen when charges are added; renewal reminders come from the calendar file, 7, 3 and 1 day before each charge.
- Built for one user: me. No real statement or live queue file is in the repo.
