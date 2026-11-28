# Privacy

**CSV mode is gone.** The app now does one thing: a local, read-only Lloyds link that sends alerts.

## The short version

Your bank password, OTP, card number, sort code, account number and balance are never asked for, seen or stored. TrueLayer runs the sign-in on its own hosted page. SubRadar requests only `accounts` and `transactions` — never `info`, `balance`, `payments` or cancellation permission. It cannot move money or cancel anything.

The only network call containing bank data is between the local connector on your machine and TrueLayer. The browser talks only to `127.0.0.1:5174`. There is no cloud database, no account, no analytics and no third-party script.

## What lives where

| Data | Where it lives | Leaves your device? |
| --- | --- | --- |
| Charge date, merchant, amount, currency | This browser (`localStorage`) | No |
| Internal TrueLayer transaction ID, used only to avoid duplicates | This browser | No |
| Alert keys already shown | This browser | No |
| Your name and email | Sent once to TrueLayer’s secure page to start consent | Yes, only for that page |
| TrueLayer client ID and secret | Local connector environment variables | No, never sent to the browser |
| Raw bank response | Local queue at `connector/data/state.json` (gitignored, mode 600) | No |

TrueLayer and Lloyds necessarily see the authorised connection itself. No app can hide that.

## Who can see it

- Nobody else, unless they use this device. There is no login and no remote server.
- The local connector binds to `127.0.0.1`, checks the Host header, checks the browser origin, and requires a session token for every API call.
- Signed webhooks are verified against TrueLayer’s published keys. Webhooks are optional.

## Your controls

- **Remove from this device** clears the local link and the charges stored in this browser. Consent stays at Lloyds until you revoke it in your Lloyds app.
- Clearing browser site data also removes the stored charges.
- Browser notifications can be turned off at any time in browser settings.

## Honest limits

- The app only knows charges fetched through the link. It cannot see everything you spend.
- It checks when the page opens, while the page stays open, and when you press **Fetch latest**. It cannot send an alert while the page and connector are both closed. Your bank’s own alerts are better for a push on every purchase.
- Sandbox is free; a live Lloyds connection may involve provider fees.
- This is a personal tool for one user, not an account-aggregation service.
