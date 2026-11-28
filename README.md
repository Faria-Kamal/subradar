# SubRadar

A private subscription radar I built for myself.

It reads a bank statement CSV, or a local Lloyds link when I set one up, finds recurring charges, flags the ones I forgot, predicts the next payment, and exports calendar reminders.

The core app is a local-first installable web app (PWA). There is no backend, no account and no paid API. CSV data never leaves the device it is opened on.

The optional local Lloyds link fetches recent debits without a CSV file. It runs only on my machine, requests read-only account and transaction scopes, and is off by default. See [CONNECTOR.md](./CONNECTOR.md).

This is a personal tool, not a product or a service. It never moves money and never cancels anything.

![SubRadar overview with demo data](docs/screenshot.jpeg)

---

## What it does

- Imports a bank statement exported as **CSV** (comma, semicolon, tab or pipe separated).
- Optionally fetches recent Lloyds debits through a **local read-only link** — no manual file needed.
- Parses `Date`, `Description` and `Amount` (or a separate `Debit` column), including `£`, `₹`, `Tk` and `$` formatting.
- Groups charges by **normalised merchant + amount**, then detects weekly, monthly, quarterly and yearly cadence.
- Spots **trial conversions** — a tiny first charge followed by the real price.
- Cross-checks detected patterns against subscriptions I confirmed, so known charges drop off the suspect list.
- Shows a **confidence score** and lets me confirm or dismiss each suspect.
- Predicts the **next charge date**, including short-month clamping (31 Jan + 1 month = 28 Feb).
- Exports an **`.ics` calendar file** with reminders 7, 3 and 1 day before each renewal.
- Fires a **browser notification** when a newly added charge matches a confirmed subscription.
- Offers an optional **encrypted lock** (AES-GCM, PBKDF2 150k iterations), JSON backup/restore and a one-click wipe.

## What I left out on purpose

| Left out | Why |
| --- | --- |
| Bank login in CSV mode | It would add token-theft and payment-permission risk for no benefit to a CSV tool. |
| Cloud server or database | CSV data stays local; there is nothing central to breach or pay for. |
| Real-time push for every purchase | The bank's own alerts are better for that. SubRadar checks when I open the app or press Fetch latest. |
| Auto-cancellation | No accidental cancellation, no terms-of-service problems. |
| Analytics or third-party scripts | No silent data leak. |
| Completeness guarantee | It only knows what I import or connect. The UI says so. |

See [PRIVACY.md](./PRIVACY.md) for the full risk model.

---

## Run it locally

No install, no build, no dependencies.

```powershell
# From this folder
node serve.mjs
# visit http://localhost:5173
```

Then click **Try demo** to load clearly fictional data and see the whole flow.

Open `data/sample-statement.csv` to test an import manually.

For the optional Lloyds link, follow [CONNECTOR.md](./CONNECTOR.md). The local link runs separately on `127.0.0.1:5174` and is never used by the public demo. After one-time setup, click **Connect Lloyds** in the app.

## Test the detection engine

```powershell
npm test
npm run test:webhook
```

13 tests cover normalisation, date/amount parsing, cadence detection, trial detection, dismissal, month-end clamping, calendar generation, CSV import and signed TrueLayer-style webhooks. `test:webhook` uses a throwaway key and fictional data — no bank credentials required.

## Install it on your phone

1. Serve the folder over HTTPS (GitHub Pages does this for free) or localhost.
2. Open it in Chrome/Edge on Android, or Safari on iOS (16.4+).
3. Use **Add to Home Screen** / **Install app**.
4. It then opens full-screen and works offline after the first load.

---

## Deploy to GitHub Pages (free)

This project is already published:

- Repository: https://github.com/Faria-Kamal/subradar
- Live demo: https://faria-kamal.github.io/subradar/

To deploy a fork of your own, create a public repo, push this folder to `main`, then use **Settings → Pages → Deploy from a branch → main / root → Save**. The app uses relative paths, so it works from a repository subfolder.

---

## Risks I thought about

| Risk | How I handled it |
| --- | --- |
| Money lost through the app | No payment scope, no credentials, no cancellation. It cannot move money. |
| Stolen bank data | CSV mode fetches nothing. The optional Lloyds link uses read-only scopes and local storage. |
| Someone reading the data on this device | Optional passphrase lock with AES-GCM; no notification previews of amounts. |
| Phishing via fake cancel links | Only official merchant domains are stored; no generated cancel links. |
| Trusting the radar too much | Confidence scores, advisory copy, and a reminder to check the statement too. |
| Cost | Core app is zero. Sandbox is free; production TrueLayer/provider fees may apply if I enable the live link. |
| Regulatory exposure | Personal use only; no account aggregation service offered to others. |

---

## Ideas I haven't built

- PDF statement parsing with an on-device parser.
- Better merchant aliases learned from user confirmations.
- A "yearly cost" forecast chart from confirmed subscriptions.
- A local scheduler that creates read-only transaction requests, if manual refresh becomes limiting.

## Design notes

Plain HTML, CSS and ES modules. No framework, no bundler. The detection engine is a pure module (`assets/js/detect.js`) so it can be unit-tested with Node's built-in test runner. The service worker caches the shell for offline use.

The paper-and-ink palette and Newsreader + IBM Plex Sans typography match the rest of my portfolio.
