# Adding this to the portfolio

Keep the claim modest and factual. This is a personal tool, not a funded startup or a shipped product.

## Short card copy

> **SubRadar — local-first subscription radar**
>
> An installable web app that finds recurring charges in a bank CSV, flags forgotten trials and predicts renewals. No backend, no bank credentials, no cost. Built with plain JavaScript, a unit-tested detection module and Web Crypto.

## Case-study paragraphs

> I built SubRadar after repeatedly finding small recurring charges I had forgotten about. The tool imports a bank statement CSV, normalises merchant descriptors, clusters charges by amount and cadence, and flags patterns the user has not confirmed. A trial-detection rule catches a very small first charge followed by the regular price.
>
> The design constraint was trust. I removed the backend entirely: no account, no bank connection, no card data and no payment permissions. Data stays in browser storage, with optional AES-GCM encryption, JSON backup and a one-click wipe. Renewal reminders are exported as an `.ics` calendar file because that is more reliable than a background notification on a phone.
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
4. Do not publish any real statement or personal financial data in the repo. `data/sample-statement.csv` is fictional.

## What not to claim

- Don't call it an AI/ML product. The detection is rule-based and deterministic.
- Don't claim it connects to banks. It does not.
- Don't claim real-time alerts. Alerts happen on import; renewal reminders come from the calendar export.
- Don't quote user numbers. It was built for one user: me.
