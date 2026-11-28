# Adding this to the portfolio

Keep the claim modest and factual. This is a personal tool, not a funded startup or a shipped product.

## Short card copy

> **SubRadar — local-first subscription radar**
>
> An installable web app that finds recurring charges in a bank CSV, flags forgotten trials and predicts renewals. Local-first, with an optional UK-only read-only connector. Built with plain JavaScript, a unit-tested detection module and Web Crypto.

## Case-study paragraphs

> I built SubRadar after repeatedly finding small recurring charges I had forgotten about. The tool imports a bank statement CSV, normalises merchant descriptors, clusters charges by amount and cadence, and flags patterns the user has not confirmed. A trial-detection rule catches a very small first charge followed by the regular price.
>
> The design constraint was trust. The core app has no account, no cloud backend, no card data and no payment permissions. Data stays in browser storage, with optional AES-GCM encryption, JSON backup and a one-click wipe. Renewal reminders are exported as an `.ics` calendar file because that is more reliable than a background notification on a phone.
>
> I later added an opt-in local connector for UK bank links. It uses TrueLayer Data v3 with read-only `accounts` and `transactions` scopes, keeps credentials out of the browser, verifies signed webhooks, and queues charges locally for review before import. It runs only on the owner's machine; the public demo remains CSV-only.
>
> The detection logic is a pure JavaScript module tested with Node's built-in test runner. The app is a static PWA, so hosting is free on GitHub Pages and it works offline after the first load.

## Steps

Already done for this project:

- Repo: https://github.com/Faria-Kamal/subradar
- Live demo: https://faria-kamal.github.io/subradar/
- GitHub Pages: enabled from `main` / root

Remaining for you:

1. Paste the live URL into the Work card in `index.html` (or `faria-kamal-next/` if you publish the Next.js version later).
2. Link the repo as the "paper trail".
3. Use the **Try demo** button for visitors — it loads fictional data only.
4. Mention the connector as opt-in only. The hosted demo cannot use a local connector and should be presented as CSV-only.
5. Do not publish any real statement, live queue state or personal financial data in the repo. `data/sample-statement.csv` is fictional and `connector/data/` is gitignored.

## What not to claim

- Don't call it an AI/ML product. The detection is rule-based and deterministic.
- Don't claim the public demo connects to banks. Only the optional local connector can, and only read-only in the UK.
- Don't claim real-time alerts. Alerts happen when charges are imported; renewal reminders come from the calendar export.
- Don't quote user numbers. It was built for one user: me.
