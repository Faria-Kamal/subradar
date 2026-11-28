# SubRadar — portfolio copy

## Card copy

> **SubRadar — read-only payment alerts**
>
> A one-screen notifier that flags new debits, recurring charges, converted trials and renewals within a week. The demo runs instantly with fictional payments; the optional live link uses read-only TrueLayer scopes.

## Case study

> I built SubRadar after repeatedly finding small charges I had forgotten about. The first version was a full CSV dashboard. I stripped it down to one screen because the only thing I actually wanted was a quiet alert when something changed.
>
> The app now opens with a demo made of fictional payments, so the whole interaction can be seen without a bank login. Each alert drops into the page as a swinging monkey, with a phone notification when permission is granted. The four alert types are a new debit, a recurring charge, a converted trial and a renewal within seven days.
>
> The optional live connector uses TrueLayer Data API v3 with a hosted consent page. It requests only read-only `accounts` and `transactions` scopes, never payment permission, and binds only to `127.0.0.1`. Signed webhooks are verified against TrueLayer’s published JWKS. No bank password, card number or account number reaches this app.
>
> TrueLayer’s current policy limits production access to approved commercial accounts, so real Lloyds access is not available for a personal project. I kept that boundary explicit in the README and made the demo the default portfolio path rather than pretending a personal live connection is possible.

## Link

- Repo: https://github.com/Faria-Kamal/subradar

## Facts worth keeping straight

- One screen: demo, alerts, payments. No CSV import, dashboard, calendar export, lock or backup.
- Demo is fictional, local and free. Live access needs an approved TrueLayer business account.
- No account, no cloud, no analytics, no paid API in the demo.
- Alerts happen when the page checks; there is no instant push while the page and connector are closed.
- Built for one user. No real statement or live queue file is in the repo.
