# LinkedIn post draft

Honest, specific, slightly proud — no "thrilled to announce", no invented metrics.
URLs are already filled in.

---

I kept finding subscriptions I had forgotten about.

Not big ones. Small recurring charges that had quietly turned from a free trial into £2.99 a month, an annual debit I no longer remembered signing up for, a merchant name on a statement that didn't match the service I actually use.

So I built a small tool for myself: **SubRadar**.

It takes a bank statement exported as CSV, groups repeated charges by merchant and amount, works out the billing cadence, and flags the ones I haven't confirmed. It then predicts the next charge and exports a calendar file that reminds me three days and one day before it happens.

The constraint I set was that it must cost nothing and must not make me nervous about my bank data:

- the core app has no server, database or account
- no bank login, card details or payment permissions in that core flow
- no automatic cancellation — I stay in control
- everything stays in the browser, with an optional encrypted lock

I later added an opt-in local connector for UK bank links. It uses read-only account and transaction scopes, never sees bank credentials, and queues charges locally for review. The hosted demo stays CSV-only.

It is a radar, not an accountant. It only knows what I import, and the interface says so. That limitation shaped the design more than any feature did.

Built with plain HTML, CSS and JavaScript, a small detection module that can be unit-tested with Node, and a service worker so it installs on my phone like an app.

Code: https://github.com/Faria-Kamal/subradar
Live demo (fictional data): https://faria-kamal.github.io/subradar/

If you have ever found a charge you couldn't place, you'll know why this was worth a weekend.

---

## Shorter version, if you prefer

I forgot a subscription. Then I found another one. Then I stopped trusting my own memory and built SubRadar instead.

It reads a bank CSV, spots recurring charges — including trials that became paid plans — predicts the next renewal, and exports calendar reminders. The core app has no server, no bank login and no cloud. There's also an opt-in local UK connector with read-only scopes for when a CSV isn't enough.

It's a useful little tool rather than a grand product, and it taught me a lot about designing for trust when the data is money.

Code: https://github.com/Faria-Kamal/subradar
Demo: https://faria-kamal.github.io/subradar/
