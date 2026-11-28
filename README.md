# SubRadar

**A private subscription radar.** It finds recurring charges in a bank CSV, flags the ones you forgot, predicts the next renewal, and exports calendar reminders.

It is a **local-first installable web app (PWA)**. There is no backend, no account, no bank login and no paid API. Your financial data never leaves the device it is opened on.

> This is built for one person (me). It is a radar, not an accountant, and it never moves money or cancels anything.

![SubRadar overview with demo data](docs/screenshot.jpeg)

---

## What it actually does

- Imports a bank statement exported as **CSV** (comma, semicolon, tab or pipe separated).
- Parses `Date`, `Description` and `Amount` (or a separate `Debit` column), including `£`, `₹`, `Tk` and `$` formatting.
- Groups charges by **normalised merchant + amount**, then detects weekly, monthly, quarterly and yearly cadence.
- Spots **trial conversions** — a tiny first charge followed by the real price.
- Cross-checks detected patterns against subscriptions you confirmed, so "known" charges drop off the suspect list.
- Calculates a **confidence score** and lets you confirm or dismiss each suspect.
- Predicts the **next charge date**, including short-month clamping (31 Jan + 1 month = 28 Feb).
- Exports an **`.ics` calendar file** with reminders 3 days and 1 day before each renewal.
- Can fire a **browser notification** when a newly imported charge matches a confirmed subscription.
- Offers an optional **encrypted lock** (AES-GCM, PBKDF2 150k iterations), JSON backup/restore and a one-click wipe.

## What it deliberately does not do

| Not included | Why |
| --- | --- |
| No bank connection or credentials | Removes token theft, payment permission and regulatory risk. |
| No server or database | Nothing to breach, nothing to pay for. |
| No auto-cancellation | No accidental cancellation, no terms-of-service problems. |
| No analytics or third-party scripts | No silent data leak. |
| No guarantee of completeness | It only knows what you import. The UI says so. |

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

## Test the detection engine

```powershell
npm test
```

11 tests cover normalisation, date/amount parsing, cadence detection, trial detection, dismissal, month-end clamping, calendar generation and CSV import.

## Install it on your phone

1. Serve the folder over HTTPS (GitHub Pages does this for free) or localhost.
2. Open it in Chrome/Edge on Android, or Safari on iOS (16.4+).
3. Use **Add to Home Screen** / **Install app**.
4. It then opens full-screen and works offline after the first load.

---

## Deploy to GitHub Pages (free)

1. Create a public repository, e.g. `subradar`.
2. Push this folder to `main`.
3. **Settings → Pages → Build and deployment → Deploy from a branch → main / root → Save**.
4. Live URL: `https://<username>.github.io/subradar/`.

The app uses relative paths, so it works from a repository subfolder. If you use a `<username>.github.io` repo instead, the URL is `https://<username>.github.io/`.

---

## Risk mitigation summary

| Risk | Control in this build |
| --- | --- |
| Money lost through the app | No payment scope, no credentials, no cancellation. Impossible by design. |
| Stolen bank data | No bank data is fetched. Only what you import is stored, locally. |
| Device data read by others | Optional passphrase lock with AES-GCM; no notification previews of amounts. |
| Phishing via fake cancel links | Only official merchant domains are stored; no generated cancel links. |
| Missed charges from over-reliance | Confidence scores, "advisory" copy, and a reminder to check your statement. |
| Vendor cost | Zero. No paid API, no hosting fee, no app-store fee. |
| Regulatory exposure | Personal use only; no account aggregation service offered to others. |

---

## Suggested next steps (not built yet)

- PDF statement parsing with an on-device parser.
- Better merchant aliases learned from user confirmations.
- A "yearly cost" forecast chart from confirmed subscriptions.
- Optional read-only UK Open Banking connector — only if this ever stops being personal-use.

## Design notes

Plain HTML, CSS and ES modules. No framework, no bundler. The detection engine is a pure module (`assets/js/detect.js`) so it can be unit-tested with Node's built-in test runner. The service worker caches the shell for offline use.

Cool-paper palette and typography match the owner's existing portfolio (Newsreader + IBM Plex Sans).
