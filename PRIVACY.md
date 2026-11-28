# Privacy

## Demo mode — the default

The demo uses fictional payments made up in JavaScript. No bank connection, no credentials, no network call containing payment data, no analytics. The fictional charges and alerts live only in this browser (`localStorage`). Press **Clear demo** to remove them.

The page loads fonts from Google and, when installed, registers a small service worker for offline use and notifications. Those are ordinary static-site assets. There is no backend in demo mode.

## Optional live mode — approved accounts only

Live bank access is not available for personal or hobbyist TrueLayer projects. It needs an approved TrueLayer business account. If you have one, the local connector works like this:

- Your bank password, OTP, card number, sort code, account number and balance are never asked for, seen or stored. TrueLayer runs the sign-in on its own hosted page.
- The connector requests only `accounts` and `transactions` — never `info`, `balance`, `payments` or cancellation permission. It cannot move money or cancel anything.
- The only network call containing bank data is between the local connector on your machine and TrueLayer. The browser talks only to `127.0.0.1:5174`.
- There is no cloud database, no account and no third-party script.

## What lives where

| Data | Where it lives | Leaves your device? |
| --- | --- | --- |
| Demo charges, alerts, alert keys | This browser (`localStorage`) | No |
| Live charge date, merchant, amount, currency | This browser (`localStorage`) | No |
| Internal transaction ID, used only to avoid duplicates | This browser | No |
| Your name and email | Sent once to TrueLayer’s hosted page to start consent | Yes, only for that page |
| TrueLayer client ID and secret | Local connector environment variables | No, never sent to the browser |
| Raw bank response | Local queue at `connector/data/state.json` (gitignored, mode 600) | No |

TrueLayer and the bank necessarily see the authorised connection itself. No app can hide that.

## Your controls

- **Clear demo** removes fictional charges and alerts from this browser.
- **Remove from this device** clears a live link and local charges. It does not revoke consent at the bank; do that in your bank app.
- Clearing browser site data also removes stored charges.
- Browser notifications can be turned off at any time in browser settings.

## Honest limits

- Demo alerts are fictional. Live alerts only know charges fetched through the link.
- The app checks when the page opens, while the page stays open, and when you press **Fetch latest**. It cannot send an alert while the page and connector are closed.
- Your bank’s own alerts are better for a push on every purchase.
- Sandbox is for mock testing; production access is a commercial TrueLayer decision.
- This is a personal portfolio project, not an account-aggregation service.
