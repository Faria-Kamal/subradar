# SubRadar — portfolio copy

## Card copy

> **SubRadar — local banking notifier**
>
> I built this because I kept missing small recurring charges. Connect Lloyds once, and it reads outgoing payments and alerts me to new debits, repeating charges, trials that became paid, and renewals within a week. Read-only and local.

## Case study

> I built SubRadar after repeatedly finding small charges I had forgotten about. The first version was a full CSV dashboard. I stripped it down to one screen because the only thing I actually wanted was a quiet alert when something changed.
>
> The app connects to Lloyds through TrueLayer's hosted consent page, so it never sees my bank password, card number or account number. A small Node connector runs only on my machine and requests read-only `accounts` and `transactions` scopes. There is no payment permission and no way to cancel anything. Outgoing payments stay in browser storage; incoming money is ignored.
>
> A rules-based detector looks for repeated merchants and amounts, trial-to-paid patterns and the next renewal date. Four alert types come out of it: a new debit, a recurring charge, a converted trial, and a renewal within seven days. Each alert drops into the page as a swinging monkey, with a phone notification when permission is granted.
>
> The connector verifies signed TrueLayer webhooks, binds only to `127.0.0.1`, checks browser origins and uses a local session token. The detection logic is a pure JavaScript module tested with Node's built-in test runner. There is no hosted demo: the bank link only works from the owner's computer.

## Link

- Repo: https://github.com/Faria-Kamal/subradar

## Facts worth keeping straight

- One screen only: connect, read, alert. No CSV import, dashboard, calendar export, lock or backup.
- Local-first. No account, no cloud, no analytics, no paid API in the core.
- Sandbox is free; a real Lloyds connection may have provider fees.
- Alerts happen when the page checks; there is no instant push while the page and connector are closed.
- Built for one user. No real statement or live queue file is in the repo.
